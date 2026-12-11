(() => {
  'use strict';

  const gameEndpoint = '/api/paypal/subscription';
  const portalEndpoint = 'https://tcg.yekelle-boulet.workers.dev' + gameEndpoint;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  const subscriptions = state => state.items.filter(item => item.kind === 'subscription');
  const terminal = item => (item?.state === 'cancelled' && item.providerState === 'CANCELLED')
    || (item?.state === 'ended' && item.providerState === 'EXPIRED');
  const continuable = item => ['pending', 'unverified'].includes(item?.state)
    && (item.providerState == null || ['UNKNOWN', 'APPROVAL_PENDING'].includes(item.providerState));
  const currentSubscription = items => items.find(item => ['active', 'suspended'].includes(item.state))
    ?? items.find(item => !terminal(item) && item.state !== 'archived') ?? items[0];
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
    const raw = payload?.creation?.approvalUrl;
    if (item?.intentId !== payload?.creation?.intentId || !continuable(item) || typeof raw !== 'string') return null;
    try {
      const url = new URL(raw);
      const tokens = url.searchParams.getAll('ba_token');
      if (url.origin !== 'https://www.paypal.com' || url.pathname !== '/webapps/billing/subscriptions'
          || url.username || url.password || url.hash || tokens.length !== 1 || !/^BA-[A-Z0-9]{1,128}$/.test(tokens[0])) return null;
      return url.origin + url.pathname + '?ba_token=' + encodeURIComponent(tokens[0]);
    } catch {
      return null;
    }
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
    const previous = items.find(terminal);
    const input = {
      action: 'start', kind: 'subscription', amount: '1.00',
      requestId: requestId(view, 'start', previous?.intentId)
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

  async function request(view, input) {
    const endpoint = view.endpoint ?? gameEndpoint;
    if (endpoint !== gameEndpoint && endpoint !== portalEndpoint) throw Error('unavailable');
    const token = await sessionToken(view);
    const reply = await window.fetch(endpoint, {
      method: 'POST', credentials: endpoint === gameEndpoint ? 'same-origin' : 'omit',
      cache: 'no-store', redirect: 'error', signal: view.controller.signal,
      headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token},
      body: JSON.stringify(input)
    });
    if (await sessionToken(view) !== token) throw Error('session');
    if (reply.status === 409) throw Error('review');
    if (reply.status !== 200) throw Error('unavailable');
    const payload = await reply.json();
    const state = ['start', 'cancel'].includes(input.action) ? payload?.state : payload;
    if (!view.current() || !validState(state, view.owner)) throw Error('unavailable');
    return {payload, state};
  }

  window.DEADELUSTV_PAYPAL_MONTHLY = Object.freeze({
    uuid, subscriptions, terminal, currentSubscription, canStart, approvalFor, requestId, startInput, request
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

  function reset() {
    activeView?.controller.abort();
    activeView = null;
    confirm.disabled = false;
    status.textContent = '';
  }

  async function pay() {
    if (!dialog.open || activeView) return;
    const siteAuth = endpoint === portalEndpoint ? window.DEADELUSTV_AUTH : null;
    const gameAuth = endpoint === gameEndpoint ? window.TCGAuth : null;
    const view = {endpoint, controller: new AbortController(), requests};
    activeView = view;
    confirm.disabled = true;
    status.textContent = 'Vérification de ton abonnement…';
    const current = () => activeView === view && dialog.open;
    view.current = () => current() && (siteAuth
      ? window.DEADELUSTV_AUTH === siteAuth && (!siteAuth.userId || siteAuth.userId === view.owner)
      : window.TCGAuth === gameAuth && gameAuth?.user?.id === view.owner && gameAuth?.client === view.client);
    try {
      if (!siteAuth && !gameAuth) throw Error('unavailable');
      view.client = siteAuth ? await siteAuth.getClient() : gameAuth.client;
      if (!current()) return;
      const session = await view.client?.auth.getSession();
      if (!current()) return;
      view.owner = session?.data?.session?.user?.id;
      if (session?.error) throw Error('session');
      if (!uuid.test(view.owner ?? '')) {
        const auth = siteAuth ?? gameAuth;
        status.textContent = 'Connecte-toi avec Twitch pour associer le soutien à ton compte, puis ouvre de nouveau cette fenêtre.';
        await auth.signIn();
        return;
      }
      const {state} = await request(view, {action: 'state'});
      const input = startInput(view, state);
      if (!input) {
        status.textContent = 'Un abonnement est déjà associé à ce compte. Consulte son statut dans ton profil TCG.';
        return;
      }
      if (!view.current()) return;
      const result = await request(view, input);
      const approval = approvalFor(result.state, result.payload);
      if (!view.current()) return;
      if (!approval) throw Error('unavailable');
      status.textContent = 'Ouverture de PayPal…';
      window.location.assign(approval);
    } catch (error) {
      if (current()) {
        status.textContent = error.message === 'session'
          ? 'Ta session a changé. Reconnecte-toi avec Twitch pour continuer.'
          : 'Le paiement est momentanément indisponible. Tu peux réessayer.';
      }
    } finally {
      if (current()) {
        activeView = null;
        confirm.disabled = false;
      }
    }
  }

  window.document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-paypal-support-open]');
    if (!trigger || trigger.disabled || dialog.open) return;
    reset();
    dialog.showModal();
    back.focus();
  });
  back.addEventListener('click', () => { reset(); dialog.close(); });
  confirm.addEventListener('click', () => { if (!confirm.disabled) void pay(); });
  window.addEventListener('deadelustv:auth-change', event => {
    if (activeView?.owner && event.detail?.userId !== activeView.owner) {
      reset();
      status.textContent = 'Ta session a changé. Reconnecte-toi avec Twitch pour continuer.';
    }
  });
  dialog.addEventListener('cancel', reset);
  dialog.addEventListener('close', () => { if (!dialog.open) reset(); });
})();
