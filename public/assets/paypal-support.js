(() => {
  'use strict';

  const navigation = window.DEADELUSTV_PAYPAL_NAVIGATION;
  const gameEndpoint = '/api/paypal/subscription';
  const portalEndpoint = 'https://tcg.yekelle-boulet.workers.dev' + gameEndpoint;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  const verificationLimit = 90000;
  const accountStateLifetime = 30000;
  const verifyingMessage = 'Vérification de ta demande auprès de PayPal… Compte environ 5 secondes entre deux contrôles.';
  const extendedMessage = 'Vérification de ta demande auprès de PayPal… Le prochain contrôle prendra un peu plus de temps.';
  const closedMessage = 'La fenêtre de paiement a été fermée. Tu peux réessayer.';
  const pendingMessage = 'La vérification auprès de PayPal prend plus de temps. Tu peux réessayer dans un instant.';
  const subscriptions = state => state.items.filter(item => item.kind === 'subscription');
  const terminal = item => (item?.state === 'cancelled' && item.providerState === 'CANCELLED')
    || (item?.state === 'ended' && item.providerState === 'EXPIRED');
  const continuable = item => ['pending', 'unverified'].includes(item?.state)
    && (item.providerState == null || ['UNKNOWN', 'APPROVAL_PENDING'].includes(item.providerState));
  const superseded = item => item?.state === 'superseded';
  function currentSubscription(items) {
    const current = items.filter(item => !superseded(item));
    return current.find(item => ['active', 'suspended'].includes(item.state))
      ?? current.find(item => !terminal(item) && item.state !== 'archived') ?? current[0];
  }
  const canStart = item => !item || terminal(item) || continuable(item);

  function validState(data, owner) {
    return data?.checkoutMode === 'monthly' && data.ownerId === owner
      && typeof data.subscriptionAmount === 'string' && /^1(?:\.0{1,2})?$/.test(data.subscriptionAmount)
      && Array.isArray(data.items)
      && data.items.every(item => item && typeof item.kind === 'string'
        && (item.kind !== 'subscription' || (uuid.test(item.intentId ?? '') && typeof item.state === 'string')));
  }

  function approvalFor(state, payload) {
    const item = currentSubscription(subscriptions(state));
    if (item?.intentId !== payload?.creation?.intentId || !continuable(item)) return null;
    return navigation.approvalUrl(payload.creation.approvalUrl);
  }

  function requestId(view, action, previous = 'initial', confirmedId) {
    const key = 'tcg:paypal:monthly:' + view.owner + ':' + action + ':' + previous;
    if (view.requests.has(key)) return view.requests.get(key);
    let id;
    try { id = window.sessionStorage.getItem(key); } catch {}
    if (!uuid.test(id ?? '')) {
      id = confirmedId ?? window.crypto.randomUUID();
      try { window.sessionStorage.setItem(key, id); } catch {}
    }
    view.requests.set(key, id);
    return id;
  }

  function startInput(view, state) {
    const items = subscriptions(state);
    const item = currentSubscription(items);
    if (!canStart(item)) return null;
    const input = {action: 'start', kind: 'subscription', amount: '1.00'};
    // L’historique peut être tronqué ou avoir changé depuis la dernière visite.
    // Une reprise dépend uniquement de la demande en cours pour ce compte.
    if (continuable(item)) {
      return {...input, requestId: requestId(view, 'resume', item.intentId), resumeId: item.intentId};
    }
    const previous = item ?? items.find(superseded);
    input.requestId = requestId(view, superseded(previous) ? 'restart' : 'start', previous?.intentId);
    if (terminal(item)) input.newAfter = item.intentId;
    return input;
  }

  async function sessionToken(view) {
    const {data, error} = await view.client.auth.getSession();
    const session = data?.session;
    if (error || !view.current() || session?.user?.id !== view.owner || !jwt.test(session.access_token ?? '')) {
      throw Error('session');
    }
    return session.access_token;
  }

  async function request(view, input, signal = view.controller.signal) {
    const endpoint = view.endpoint ?? gameEndpoint;
    if (endpoint !== gameEndpoint && endpoint !== portalEndpoint) throw Error('unavailable');
    const token = await sessionToken(view);
    if (signal.aborted) throw Error('cancelled');
    const reply = await window.fetch(endpoint, {
      method: 'POST', credentials: endpoint === gameEndpoint ? 'same-origin' : 'omit',
      cache: 'no-store', redirect: 'error', signal,
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token},
      body: JSON.stringify(input)
    });
    if (await sessionToken(view) !== token) throw Error('session');
    if (reply.status === 409) throw Error('review');
    if (reply.status !== 200 && (input.action !== 'start' || reply.status !== 202)) throw Error('unavailable');
    const payload = await reply.json();
    if (!view.current() || signal.aborted) throw Error('cancelled');
    if (input.action === 'start') {
      if (reply.status === 202) {
        if (payload?.checkout !== 'verifying') throw Error('unavailable');
        const delay = Number.isInteger(payload.retryAfterMs) ? payload.retryAfterMs : 4000;
        return {retryAfterMs: Math.min(30000, Math.max(2000, delay))};
      }
      if (payload?.checkout === 'restart') {
        if (!uuid.test(payload.previousIntentId ?? '')) throw Error('unavailable');
        return {previousIntentId: payload.previousIntentId};
      }
    }
    const state = ['start', 'cancel'].includes(input.action) ? payload?.state : payload;
    if (!validState(state, view.owner)) throw Error('unavailable');
    return {payload, state};
  }

  function waitForRetry(delay, signal, paymentWindow) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) { reject(Error('cancelled')); return; }
      // Le navigateur peut ralentir les minuteries du portail en arrière-plan.
      // Les deux fenêtres réveillent la même promesse, sans doubler la requête.
      const timers = paymentWindow && paymentWindow !== window ? [window, paymentWindow] : [window];
      const stop = timers.map(host => host.clearTimeout.bind(host, host.setTimeout(finish, delay)));
      function finish() {
        signal.removeEventListener('abort', finish);
        for (const clear of stop) clear();
        if (signal.aborted) reject(Error('cancelled'));
        else resolve();
      }
      signal.addEventListener('abort', finish, {once: true});
    });
  }

  async function startCheckout(view, {resumeId, ...initial}, onVerifying, paymentWindow) {
    const viewSignal = view.controller.signal;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    viewSignal.addEventListener('abort', cancel, {once: true});
    if (viewSignal.aborted) cancel();
    const timer = setTimeout(cancel, verificationLimit);
    let input = initial;
    try {
      while (true) {
        const result = await request(view, input, controller.signal);
        if (result.retryAfterMs) {
          const message = result.retryAfterMs > 5000 ? extendedMessage : verifyingMessage;
          onVerifying(message, result.retryAfterMs);
          await waitForRetry(result.retryAfterMs, controller.signal, paymentWindow);
          onVerifying(message, 0);
          continue;
        }
        if (!result.previousIntentId) {
          const created = result.payload.creation?.intentId;
          if (resumeId && !input.recover && created !== resumeId) throw Error('review');
          const item = currentSubscription(subscriptions(result.state));
          if (continuable(item) && item.intentId === created) {
            requestId(view, 'resume', created, input.requestId);
          }
          return result;
        }
        if (input.recover || (resumeId && result.previousIntentId !== resumeId)) throw Error('review');
        const previous = result.previousIntentId;
        input = {...initial, requestId: requestId(view, 'restart', previous), newAfter: previous, recover: true};
      }
    } catch (error) {
      if (controller.signal.aborted && !viewSignal.aborted) throw Error('pending');
      throw error;
    } finally {
      clearTimeout(timer);
      viewSignal.removeEventListener('abort', cancel);
    }
  }

  window.DEADELUSTV_PAYPAL_MONTHLY = Object.freeze({
    uuid, subscriptions, terminal, currentSubscription, canStart, approvalFor, requestId, startInput,
    request, startCheckout, pendingMessage
  });

  const dialog = window.document?.getElementById('paypal-support-dialog');
  if (!dialog) return;
  const endpoint = dialog.dataset.paypalSupportEndpoint;
  if (endpoint !== gameEndpoint && endpoint !== portalEndpoint) return;
  const confirm = dialog.querySelector('[data-paypal-support-confirm]');
  const status = dialog.querySelector('[data-paypal-support-status]');
  const back = dialog.querySelector('[data-paypal-support-close]');
  const requests = new Map();
  let activeView;
  let returningView;
  let lastRead;
  let newTab = false;
  let features = '';

  function reset() {
    activeView?.controller.abort();
    activeView = null;
    confirm.disabled = false;
    delete status.dataset.verifying;
    status.textContent = '';
  }

  function createView(returningOwner) {
    const siteAuth = endpoint === portalEndpoint ? window.DEADELUSTV_AUTH : null;
    const gameAuth = endpoint === gameEndpoint ? window.TCGAuth : null;
    const view = {endpoint, siteAuth, auth: siteAuth ?? gameAuth, controller: new AbortController(), requests};
    view.isOpen = () => (activeView === view && dialog.open) || returningView === view;
    view.current = () => view.isOpen() && (siteAuth
      ? window.DEADELUSTV_AUTH === siteAuth && (!siteAuth.userId || siteAuth.userId === view.owner)
      : window.TCGAuth === gameAuth && gameAuth?.user?.id === view.owner && gameAuth?.client === view.client);
    if (returningOwner) view.owner = returningOwner;
    else activeView = view;
    return view;
  }

  async function readAccountState(view) {
    if (!view.auth) throw Error('unavailable');
    view.client = view.siteAuth ? await view.auth.getClient() : view.auth.client;
    if (!view.isOpen()) throw Error('cancelled');
    const session = await view.client?.auth.getSession();
    if (!view.isOpen()) throw Error('cancelled');
    const owner = session?.data?.session?.user?.id;
    if (session?.error || (view.owner && view.owner !== owner)) throw Error('session');
    view.owner = owner;
    if (!uuid.test(owner ?? '')) return null;
    lastRead = {owner, at: Date.now()};
    const {state} = await request(view, {action: 'state'});
    return {state, token: session.data.session.access_token, preparedAt: Date.now()};
  }

  function popupFeatures() {
    // Le jeu intégré confie le retour de paiement au portail.
    if (window.top !== window.self || window.matchMedia?.('(pointer: coarse)').matches) return '';
    const {availWidth, availHeight, availLeft = 0, availTop = 0} = window.screen ?? {};
    if (!(availWidth >= 900 && availHeight >= 600)) return '';
    const width = 500;
    const height = Math.min(700, availHeight - 80);
    const center = (start, size, offset, available, length) =>
      Math.max(offset, Math.min(offset + available - length,
        Math.round((start ?? offset) + ((size || available) - length) / 2)));
    const left = center(window.screenX, window.outerWidth, availLeft, availWidth, width);
    const top = center(window.screenY, window.outerHeight, availTop, availHeight, height);
    return 'popup=yes,resizable=yes,scrollbars=yes,width=' + width + ',height=' + height
      + ',left=' + left + ',top=' + top;
  }

  // Ouvrir pendant le clic, avant les vérifications asynchrones.
  function reservePaymentWindow(features) {
    const tab = features ? window.open('about:blank', '_blank', features) : window.open('about:blank', '_blank');
    if (!tab || tab.closed) throw Error('blocked');
    tab.opener = null;
    const doc = tab.document;
    doc.documentElement.lang = 'fr';
    doc.title = 'Soutenir le site · DeadelusTV';
    const main = doc.createElement('main');
    const title = doc.createElement('h1');
    title.textContent = 'Soutenir le site';
    const note = doc.createElement('p');
    note.textContent = verifyingMessage;
    note.setAttribute('role', 'status');
    const next = doc.createElement('p');
    const spinner = doc.createElement('span');
    spinner.setAttribute('aria-hidden', 'true');
    Object.assign(spinner.style, {
      display: 'block', margin: '1.5rem auto', width: '2rem', height: '2rem',
      border: '4px solid #91ddff40', borderTopColor: '#91ddff', borderRadius: '50%'
    });
    main.append(title, spinner, note, next);
    doc.body.append(main);
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      spinner.animate?.([{transform: 'rotate(0)'}, {transform: 'rotate(1turn)'}], {duration: 850, iterations: Infinity});
    }
    Object.assign(main.style, {textAlign: 'center', padding: '1.5rem', maxWidth: '30rem'});
    Object.assign(title.style, {fontSize: '1.4rem', margin: '0'});
    note.style.color = '#f1f1f2';
    next.style.fontSize = '.95rem';
    Object.assign(doc.body.style, {
      margin: '0', minHeight: '100vh', display: 'grid', placeItems: 'center',
      background: '#101114', color: '#e8c782', font: '1.1rem system-ui, sans-serif'
    });

    const host = doc.defaultView ?? window.document.defaultView;
    const stopCountdown = host.clearInterval.bind(host);
    let countdown;
    // Ne jamais rediriger ou fermer une fenêtre si la personne a déjà changé de page.
    function waiting() {
      try { return !tab.closed && tab.document === doc && tab.location.href === 'about:blank'; }
      catch { return false; }
    }
    return {
      target() {
        if (!waiting()) throw Error('closed');
        return tab;
      },
      showCheck(message, delay) {
        this.target();
        stopCountdown(countdown);
        if (note.textContent !== message) note.textContent = message;
        next.textContent = '';
        if (!delay) return;
        const until = Date.now() + delay;
        const tick = () => {
          if (!waiting()) { stopCountdown(countdown); return; }
          const seconds = Math.ceil((until - Date.now()) / 1000);
          next.textContent = seconds > 0 ? 'Prochaine vérification automatique dans ' + seconds + ' s.' : '';
        };
        tick();
        countdown = host.setInterval(tick, 1000);
      },
      close() {
        stopCountdown(countdown);
        if (waiting()) tab.close();
      }
    };
  }

  const pendingReturn = 'Confirmation PayPal en attente. Consulte ton profil pour suivre ton abonnement.';
  let checkout;
  let noticeTimer;
  function showReturnNotice(message) {
    clearTimeout(noticeTimer);
    const notice = window.document.getElementById('paypal-return-status');
    if (!notice) return;
    notice.textContent = message;
    if (message) noticeTimer = setTimeout(() => { notice.textContent = ''; }, 8000);
  }

  function stopCheckout() {
    checkout?.controller.abort();
    checkout = null;
    showReturnNotice('');
  }

  function watchCheckout({owner, auth, client}, intentId, popupId) {
    stopCheckout();
    const view = {owner, client, endpoint, intentId, popupId, controller: new AbortController(),
      expiresAt: Date.now() + navigation.lifetime};
    view.current = () => checkout === view && signedInOwner() === owner
      && (endpoint === portalEndpoint ? window.DEADELUSTV_AUTH === auth
        : window.TCGAuth === auth && auth.client === client);
    checkout = view;
  }

  async function checkSubscription(view) {
    const {signal} = view.controller;
    const timeout = setTimeout(() => view.controller.abort(), 90000);
    let active = false;
    try {
      // L’activation de l’abonnement et la projection des avantages peuvent arriver séparément.
      for (const [attempt, delay] of [0, 3000, 7000, 25000, 30000].entries()) {
        if (delay) await waitForRetry(delay, signal);
        if (!view.current()) return;
        let state;
        try {
          // Seul le jeu peut demander une synchronisation directe, une fois si nécessaire.
          const input = endpoint === gameEndpoint && attempt === 1 && !active
            ? {action: 'refresh', intentId: view.intentId}
            : {action: 'state', afterApproval: true};
          ({state} = await request(view, input));
        } catch (error) {
          if (signal.aborted || error.message === 'session' || !view.current()) return;
          continue;
        }
        const item = currentSubscription(subscriptions(state));
        if (item?.intentId !== view.intentId) return;
        window.TCGPayPalSupport?.sync?.(state);
        if (terminal(item) || ['suspended', 'archived', 'review'].includes(item.state)) return;
        if (item.state !== 'active' || item.providerState !== 'ACTIVE') continue;
        const benefits = state.support?.eligible === true && state.support?.benefits_enabled === true;
        if (!active || benefits) {
          void window.TCGSupport?.refresh();
          void window.DCGDailyPass?.refresh();
        }
        if (!active) showReturnNotice('Merci pour ton soutien ! Ton abonnement PayPal est actif.');
        active = true;
        if (benefits || state.support?.benefits_enabled === false) return;
      }
      if (!active && view.current()) showReturnNotice(pendingReturn);
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      clearTimeout(timeout);
      if (view.current() && !active && signal.aborted) showReturnNotice(pendingReturn);
      if (checkout === view) checkout = null;
    }
  }

  window.addEventListener('storage', event => {
    const view = checkout;
    if (!view?.popupId || event.key !== navigation.popupKey || event.newValue !== view.popupId
        || !view.current() || Date.now() >= view.expiresAt) return;
    view.popupId = null;
    lastRead = {owner: view.owner, at: Date.now()};
    showReturnNotice('Vérification de ton abonnement PayPal…');
    void checkSubscription(view);
  });

  async function pay() {
    if (!dialog.open || activeView?.paying) return;
    const source = window.location.href;
    const view = activeView ?? createView();
    view.paying = true;
    confirm.disabled = true;
    status.dataset.verifying = '';
    status.textContent = verifyingMessage;
    let pendingTab;
    const closePending = () => {
      const current = pendingTab;
      pendingTab = null;
      current?.close();
    };
    try {
      if (features || newTab) {
        pendingTab = reservePaymentWindow(features);
        // Une fermeture manuelle pendant l’attente doit libérer le bouton immédiatement.
        pendingTab.target().addEventListener?.('pagehide', () => {
          if (!pendingTab || !view.isOpen()) return;
          pendingTab = null;
          reset();
          status.textContent = closedMessage;
        }, {once: true});
        view.controller.signal.addEventListener('abort', closePending, {once: true});
      }
      let prepared = await view.preparation;
      if (!view.isOpen()) return;
      if (!prepared || Date.now() - prepared.preparedAt >= accountStateLifetime
          || await sessionToken(view) !== prepared.token) {
        prepared = await readAccountState(view);
      }
      if (!view.isOpen()) return;
      const target = pendingTab?.target() ?? window;
      if (!prepared) {
        status.textContent = 'Connecte-toi avec Twitch pour associer le soutien à ton compte, puis ouvre de nouveau cette fenêtre.';
        if (await view.auth.signIn({target}) === false) throw Error('session');
        pendingTab = null;
        return;
      }
      const input = startInput(view, prepared.state);
      if (!input) {
        status.textContent = 'Un abonnement est déjà associé à ce compte. Consulte son statut dans ton profil DCG.';
        return;
      }
      if (!view.current()) return;
      const result = await startCheckout(view, input, (message, delay) => {
        if (status.textContent !== message) status.textContent = message;
        pendingTab?.showCheck(message, delay);
      }, pendingTab ? target.document.defaultView : undefined);
      const approval = approvalFor(result.state, result.payload);
      if (!view.current()) return;
      if (!approval) throw Error('unavailable');
      status.textContent = 'Ouverture de PayPal…';
      const popupId = features && pendingTab ? window.crypto.randomUUID() : null;
      if (!navigation.openApproval(approval, source, {
        target: pendingTab?.target() ?? window, closeOnCancel: Boolean(popupId), popupId
      })) throw Error('unavailable');
      if (popupId) watchCheckout(view, result.payload.creation.intentId, popupId);
      if (pendingTab) {
        pendingTab = null;
        dialog.close();
      }
    } catch (error) {
      if (view.isOpen()) {
        if (error.message === 'blocked') status.textContent = 'Autorise les fenêtres pop-up sur ce site, puis réessaie.';
        else if (error.message === 'closed') status.textContent = closedMessage;
        else if (error.message === 'pending') status.textContent = pendingMessage;
        else if (error.message === 'session') status.textContent = 'Ta session a changé. Reconnecte-toi avec Twitch pour continuer.';
        else if (error.message === 'review') status.textContent = 'L’état de ta demande a changé. Réessaie pour le vérifier.';
        else status.textContent = 'Le paiement est momentanément indisponible. Tu peux réessayer.';
      }
    } finally {
      view.controller.signal.removeEventListener('abort', closePending);
      closePending();
      if (activeView === view) delete status.dataset.verifying;
      if (view.isOpen()) {
        activeView = null;
        confirm.disabled = false;
      }
    }
  }

  function signedInOwner() {
    return endpoint === portalEndpoint ? window.DEADELUSTV_AUTH?.userId : window.TCGAuth?.user?.id;
  }

  // Reuse only the request keys already written by a confirmed checkout in this tab.
  function hasCheckoutAttempt(owner) {
    try {
      const storage = window.sessionStorage;
      const prefix = 'tcg:paypal:monthly:' + owner + ':';
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key?.startsWith(prefix)) continue;
        const [action, previous] = key.slice(prefix.length).split(':');
        const knownAttempt = action === 'resume' ? uuid.test(previous)
          : (action === 'start' || action === 'restart') && (previous === 'initial' || uuid.test(previous));
        if (knownAttempt && uuid.test(storage.getItem(key))) return true;
      }
    } catch { /* Storage is optional. The dialog still checks the account at opening. */ }
    return false;
  }

  function prepareOnReturn() {
    const owner = signedInOwner();
    if (returningView && returningView.owner !== owner) {
      returningView.controller.abort();
      returningView = null;
    }
    if (checkout && !checkout.current()) stopCheckout();
    if ((checkout && !checkout.popupId) || !uuid.test(owner ?? '') || dialog.open || returningView || window.document.hidden
        || window.top !== window.self || !hasCheckoutAttempt(owner)) return;
    if (lastRead?.owner === owner && Date.now() - lastRead.at < 120000) return;

    // One account read on return, no polling. Never carry a response across accounts.
    const view = createView(owner);
    returningView = view;
    view.preparation = readAccountState(view).catch(() => null).finally(() => {
      if (returningView === view) returningView = null;
    });
  }

  window.addEventListener(endpoint === portalEndpoint ? 'deadelustv:auth-change' : 'tcg:auth-change', () => {
    if (!checkout?.current()) stopCheckout();
    prepareOnReturn();
  });
  window.document.addEventListener('visibilitychange', prepareOnReturn);
  prepareOnReturn();

  window.document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-paypal-support-open]');
    if (!trigger || trigger.disabled || dialog.open) return;
    reset();
    features = popupFeatures();
    newTab = endpoint === portalEndpoint && trigger.hasAttribute('data-paypal-new-tab');
    if (features) confirm.setAttribute('aria-label', 'Soutenir (nouvelle fenêtre)');
    else if (newTab) confirm.setAttribute('aria-label', 'Soutenir (nouvel onglet)');
    else confirm.removeAttribute('aria-label');
    dialog.showModal();
    back.focus();
    if (returningView && returningView.owner === signedInOwner()) {
      activeView = returningView;
      returningView = null;
    } else {
      const view = createView();
      view.preparation = readAccountState(view).catch(() => null);
    }
  });
  back.addEventListener('click', () => { reset(); dialog.close(); });
  confirm.addEventListener('click', () => { if (!confirm.disabled) void pay(); });
  window.addEventListener('deadelustv:auth-change', event => {
    if (activeView?.owner && event.detail?.userId !== activeView.owner) {
      reset();
      status.textContent = 'Ta session a changé. Reconnecte-toi avec Twitch pour continuer.';
    }
  });
  window.addEventListener('tcg:auth-change', () => {
    if (activeView?.owner && !activeView.current()) {
      reset();
      status.textContent = 'Ta session a changé. Reconnecte-toi avec Twitch pour continuer.';
    }
  });
  window.addEventListener('hashchange', () => { if (activeView) { reset(); dialog.close(); } });
  dialog.addEventListener('cancel', reset);
  dialog.addEventListener('close', () => { if (!dialog.open) reset(); });
})();
