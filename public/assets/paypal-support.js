(() => {
  'use strict';

  const navigation = window.DEADELUSTV_PAYPAL_NAVIGATION;
  const gameEndpoint = '/api/paypal/subscription';
  const portalEndpoint = 'https://tcg.yekelle-boulet.workers.dev' + gameEndpoint;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  const verificationLimit = 90000;
  const accountStateLifetime = 30000;
  const verifyingMessage = 'Vérification de ta demande auprès de PayPal…';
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

  function requestId(view, action, previous = 'initial') {
    const key = 'tcg:paypal:monthly:' + view.owner + ':' + action + ':' + previous;
    if (view.requests.has(key)) return view.requests.get(key);
    let id;
    try { id = window.sessionStorage.getItem(key); } catch {}
    if (!uuid.test(id ?? '')) {
      id = window.crypto.randomUUID();
      try { window.sessionStorage.setItem(key, id); } catch {}
    }
    view.requests.set(key, id);
    return id;
  }

  function startInput(view, state) {
    const items = subscriptions(state);
    const item = currentSubscription(items);
    if (!canStart(item)) return null;
    const previous = terminal(item) ? item : items.find(candidate => terminal(candidate) || superseded(candidate));
    const action = superseded(previous) ? 'restart' : 'start';
    const input = {
      action: 'start', kind: 'subscription', amount: '1.00',
      requestId: requestId(view, action, previous?.intentId)
    };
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

  function waitForRetry(delay, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) { reject(Error('cancelled')); return; }
      const cancel = () => { clearTimeout(timer); reject(Error('cancelled')); };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', cancel);
        resolve();
      }, delay);
      signal.addEventListener('abort', cancel, {once: true});
    });
  }

  async function startCheckout(view, initial, onVerifying) {
    const viewSignal = view.controller.signal;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    viewSignal.addEventListener('abort', cancel, {once: true});
    if (viewSignal.aborted) cancel();
    const timer = setTimeout(cancel, verificationLimit);
    let input = initial;
    let verifying = false;
    try {
      while (true) {
        const result = await request(view, input, controller.signal);
        if (result.retryAfterMs) {
          if (!verifying) onVerifying(verifyingMessage);
          verifying = true;
          await waitForRetry(result.retryAfterMs, controller.signal);
          continue;
        }
        if (!result.previousIntentId) return result;
        if (input.recover) throw Error('review');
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
  let newTab = false;

  function reset() {
    activeView?.controller.abort();
    activeView = null;
    confirm.disabled = false;
    status.textContent = '';
  }

  function createView() {
    const siteAuth = endpoint === portalEndpoint ? window.DEADELUSTV_AUTH : null;
    const gameAuth = endpoint === gameEndpoint ? window.TCGAuth : null;
    const view = {endpoint, siteAuth, auth: siteAuth ?? gameAuth, controller: new AbortController(), requests};
    view.isOpen = () => activeView === view && dialog.open;
    view.current = () => view.isOpen() && (siteAuth
      ? window.DEADELUSTV_AUTH === siteAuth && (!siteAuth.userId || siteAuth.userId === view.owner)
      : window.TCGAuth === gameAuth && gameAuth?.user?.id === view.owner && gameAuth?.client === view.client);
    activeView = view;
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
    const {state} = await request(view, {action: 'state'});
    return {state, token: session.data.session.access_token, preparedAt: Date.now()};
  }

  // Réserver l’onglet pendant le clic, avant les vérifications asynchrones.
  function reserveTab() {
    const tab = window.open('about:blank', '_blank');
    if (!tab || tab.closed) throw Error('blocked');
    tab.opener = null;
    const doc = tab.document;
    doc.documentElement.lang = 'fr';
    doc.title = 'Soutenir le site · DeadelusTV';
    doc.body.textContent = 'Préparation de PayPal…';
    Object.assign(doc.body.style, {
      margin: '0', minHeight: '100vh', display: 'grid', placeItems: 'center',
      background: '#101114', color: '#e8c782', font: '1.1rem system-ui, sans-serif'
    });

    // Si la personne a quitté cet onglet, ne pas le rediriger ni le fermer.
    function waiting() {
      try { return !tab.closed && tab.document === doc && tab.location.href === 'about:blank'; }
      catch { return false; }
    }
    return {
      target() {
        if (!waiting()) throw Error('closed');
        return tab;
      },
      close() { if (waiting()) tab.close(); }
    };
  }

  async function pay() {
    if (!dialog.open || activeView?.paying) return;
    const source = window.location.href;
    const view = activeView ?? createView();
    view.paying = true;
    confirm.disabled = true;
    status.textContent = 'Vérification de ton abonnement…';
    let pendingTab;
    const closePending = () => pendingTab?.close();
    try {
      if (newTab) {
        pendingTab = reserveTab();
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
        status.textContent = 'Un abonnement est déjà associé à ce compte. Consulte son statut dans ton profil TCG.';
        return;
      }
      if (!view.current()) return;
      const result = await startCheckout(view, input, message => { status.textContent = message; });
      const approval = approvalFor(result.state, result.payload);
      if (!view.current()) return;
      if (!approval) throw Error('unavailable');
      status.textContent = 'Ouverture de PayPal…';
      if (!navigation.openApproval(approval, source, {target: pendingTab?.target() ?? window})) throw Error('unavailable');
      if (pendingTab) {
        pendingTab = null;
        dialog.close();
      }
    } catch (error) {
      if (view.isOpen()) {
        if (error.message === 'blocked') status.textContent = 'Autorise l’ouverture d’un nouvel onglet sur ce site, puis réessaie.';
        else if (error.message === 'closed') status.textContent = 'L’onglet de paiement a été fermé. Tu peux réessayer.';
        else if (error.message === 'pending') status.textContent = pendingMessage;
        else if (error.message === 'session') status.textContent = 'Ta session a changé. Reconnecte-toi avec Twitch pour continuer.';
        else if (error.message === 'review') status.textContent = 'L’état de ta demande a changé. Réessaie pour le vérifier.';
        else status.textContent = 'Le paiement est momentanément indisponible. Tu peux réessayer.';
      }
    } finally {
      view.controller.signal.removeEventListener('abort', closePending);
      closePending();
      if (view.isOpen()) {
        activeView = null;
        confirm.disabled = false;
      }
    }
  }

  window.document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-paypal-support-open]');
    if (!trigger || trigger.disabled || dialog.open) return;
    reset();
    newTab = endpoint === portalEndpoint && trigger.hasAttribute('data-paypal-new-tab');
    if (newTab) confirm.setAttribute('aria-label', 'Soutenir (nouvel onglet)');
    else confirm.removeAttribute('aria-label');
    dialog.showModal();
    back.focus();
    const view = createView();
    view.preparation = readAccountState(view).catch(() => null);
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
