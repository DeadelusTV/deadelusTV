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
    'error', 'error_code', 'error_description', 'portal_bridge', 'portal_frame', 'streamer_oauth', 'twitch_sync',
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

  function remember(destination, target = window) {
    try {
      target.sessionStorage.setItem(storageKey, JSON.stringify({...destination, expiresAt: Date.now() + lifetime}));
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

  function openApproval(raw, source, {resumeFrame = false, target = window, closeOnCancel = false} = {}) {
    const approval = approvalUrl(raw);
    if (!approval) return false;
    const origin = window.location.origin;
    if (origin === gameOrigin && window.parent && window.parent !== window) {
      if (!window.DCGSession?.navigateInTab?.('paypal', approval)) throw Error('unavailable');
      return true;
    }
    const page = sourcePage(source);
    const frameReturn = resumeFrame === true && portalOrigins.has(origin);
    // Le marqueur reste dans la fenêtre de paiement, sur le domaine de départ.
    const destination = {page};
    if (frameReturn) destination.frameReturn = true;
    else if (closeOnCancel && target !== window) destination.closeOnCancel = true;
    const saved = page && (origin === gameOrigin || portalOrigins.has(origin))
      && remember(destination, target);
    if (frameReturn && !saved) throw Error('unavailable');
    if (!saved || origin === gameOrigin) {
      target.location.assign(approval);
      return true;
    }

    // The full page stays in this origin's tab storage. The POST carries only the PayPal approval link.
    const doc = target.document;
    const form = doc.createElement('form');
    form.method = 'post';
    form.action = gameOrigin + checkoutPath;
    form.hidden = true;
    const input = doc.createElement('input');
    input.type = 'hidden';
    input.name = 'approval';
    input.value = approval;
    form.append(input);
    if (frameReturn) {
      const field = doc.createElement('input');
      field.type = 'hidden';
      field.name = 'frame_return';
      field.value = '1';
      form.append(field);
    }
    doc.body.append(form);
    form.submit();
    return true;
  }

  window.DEADELUSTV_PAYPAL_NAVIGATION = Object.freeze({approvalUrl, openApproval});

  const location = new URL(window.location.href);
  if (location.origin === gameOrigin && location.pathname === checkoutPath) {
    const transfer = window.document.body?.dataset;
    const approval = approvalUrl(transfer?.paypalApproval);
    if (approval && portalOrigins.has(transfer?.paypalReturnOrigin)) {
      const portal = transfer.paypalReturnOrigin;
      const frameReturn = transfer.paypalFrameReturn === '1';
      const saved = remember(frameReturn ? {portal, frameReturn: true} : {portal});
      if (frameReturn && !saved) {
        window.document.querySelector('p').textContent = 'Impossible de sauvegarder le retour vers ton DCG dans cet onglet.';
        return;
      }
      window.location.replace(approval);
    }
    return;
  }
  if (location.pathname !== '/' || !(location.origin === gameOrigin || portalOrigins.has(location.origin))
      || location.searchParams.getAll('soutien').length !== 1) return;
  const outcome = location.searchParams.get('soutien');
  if (outcome !== 'annule' && outcome !== 'retour') return;
  const saved = takeDestination();
  if (location.origin === gameOrigin && portalOrigins.has(saved?.portal)
      && (outcome === 'annule' || saved.frameReturn === true)) {
    window.location.replace(saved.portal + '/?soutien=' + outcome);
    return;
  }
  if (outcome === 'retour' && saved?.frameReturn !== true) return;
  const page = sourcePage(saved?.page);
  if (outcome === 'annule' && saved?.closeOnCancel === true && !saved.frameReturn && page && window.top === window) {
    try { window.close(); } catch { /* Si la fermeture est bloquée, reprendre la page d’origine. */ }
    if (window.closed) return;
  }
  window.location.replace(page ?? (location.origin === gameOrigin ? '/#/profil' : '/'));
})();
