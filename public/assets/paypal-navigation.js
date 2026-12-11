(() => {
  'use strict';

  const gameOrigin = 'https://tcg.yekelle-boulet.workers.dev';
  const portalOrigins = new Set(['https://deadelustv.pages.dev', 'https://deadelustv.com', 'https://www.deadelustv.com']);
  const checkoutPath = '/api/paypal/checkout';
  const storageKey = 'deadelustv:paypal:return:v1';
  const lifetime = 60 * 60 * 1000;
  const transient = new Set([
    'soutien', 'code', 'state', 'scope', 'access_token', 'refresh_token', 'id_token',
    'token_type', 'token_hash', 'expires_at', 'expires_in', 'provider_token', 'provider_refresh_token',
    'error', 'error_code', 'error_description', 'portal_bridge', 'streamer_oauth', 'twitch_sync',
    'crew_auth', 'admin_session', 'ba_token', 'subscription_id'
  ]);

  function approvalUrl(raw) {
    if (typeof raw !== 'string') return null;
    try {
      const url = new URL(raw);
      const tokens = url.searchParams.getAll('ba_token');
      if (url.origin !== 'https://www.paypal.com' || url.pathname !== '/webapps/billing/subscriptions'
          || url.username || url.password || url.hash || tokens.length !== 1 || !/^BA-[A-Z0-9]{1,128}$/.test(tokens[0])) return null;
      return url.origin + url.pathname + '?ba_token=' + tokens[0];
    } catch {
      return null;
    }
  }

  function stripTransient(params) {
    const keys = [...params.keys()].filter(key => transient.has(key.toLowerCase()));
    for (const key of keys) params.delete(key);
    return keys.length > 0;
  }

  function sourcePage(raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return null;
    try {
      const url = new URL(raw, window.location.origin);
      if (url.origin !== window.location.origin || url.username || url.password || url.pathname.startsWith('//')) return null;
      stripTransient(url.searchParams);
      const hash = url.hash.slice(1);
      const question = hash.indexOf('?');
      if (question >= 0) {
        const params = new URLSearchParams(hash.slice(question + 1));
        if (stripTransient(params)) url.hash = hash.slice(0, question) + (params.size ? '?' + params : '');
      } else if (hash.includes('=') && stripTransient(new URLSearchParams(hash))) {
        url.hash = '';
      }
      return url.pathname + url.search + url.hash;
    } catch {
      return null;
    }
  }

  function remember(destination) {
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify({...destination, expiresAt: Date.now() + lifetime}));
      return true;
    } catch {
      return false;
    }
  }

  function takeDestination() {
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      window.sessionStorage.removeItem(storageKey);
      const saved = JSON.parse(raw);
      return saved?.expiresAt > Date.now() ? saved : null;
    } catch {
      return null;
    }
  }

  function openApproval(raw, source) {
    const approval = approvalUrl(raw);
    if (!approval) return false;
    const origin = window.location.origin;
    const page = sourcePage(source);
    const saved = page && (origin === gameOrigin || portalOrigins.has(origin)) && remember({page});
    if (!saved || origin === gameOrigin) {
      window.location.assign(approval);
      return true;
    }

    // The full page stays in this origin's tab storage. The POST carries only the PayPal approval link.
    const form = window.document.createElement('form');
    form.method = 'post';
    form.action = gameOrigin + checkoutPath;
    form.hidden = true;
    const input = window.document.createElement('input');
    input.type = 'hidden';
    input.name = 'approval';
    input.value = approval;
    form.append(input);
    window.document.body.append(form);
    form.submit();
    return true;
  }

  window.DEADELUSTV_PAYPAL_NAVIGATION = Object.freeze({approvalUrl, openApproval});

  const location = new URL(window.location.href);
  if (location.origin === gameOrigin && location.pathname === checkoutPath) {
    const transfer = window.document.body?.dataset;
    const approval = approvalUrl(transfer?.paypalApproval);
    if (approval && portalOrigins.has(transfer?.paypalReturnOrigin)) {
      remember({portal: transfer.paypalReturnOrigin});
      window.location.replace(approval);
    }
    return;
  }
  if (location.pathname !== '/' || !(location.origin === gameOrigin || portalOrigins.has(location.origin))
      || location.searchParams.getAll('soutien').length !== 1) return;
  const outcome = location.searchParams.get('soutien');
  if (outcome !== 'annule' && outcome !== 'retour') return;
  const saved = takeDestination();
  if (outcome === 'retour') return;
  if (location.origin === gameOrigin && portalOrigins.has(saved?.portal)) {
    window.location.replace(saved.portal + '/?soutien=annule');
    return;
  }
  window.location.replace(sourcePage(saved?.page) ?? (location.origin === gameOrigin ? '/#/profil' : '/'));
})();
