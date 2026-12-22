(() => {
  'use strict';

  const gameOrigin = 'https://tcg.yekelle-boulet.workers.dev';
  const portalOrigins = new Set(['https://deadelustv.pages.dev', 'https://deadelustv.com', 'https://www.deadelustv.com']);
  const checkoutPath = '/api/paypal/checkout';
  const storageKey = 'deadelustv:paypal:return:v1';
  const lifetime = 60 * 60 * 1000;
  const popupKey = 'deadelustv:paypal:popup:v1';
  const validPopup = id => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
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

  function openApproval(raw, source, {resumeFrame = false, target = window, closeOnCancel = false, popupId} = {}) {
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
    else if (closeOnCancel && target !== window) {
      destination.closeOnCancel = true;
      if (validPopup(popupId)) destination.popupId = popupId;
    }
    const saved = page && (origin === gameOrigin || portalOrigins.has(origin))
      && remember(destination, target);
    if (frameReturn && !saved) throw Error('unavailable');
    if (!saved || origin === gameOrigin) {
      target.location.assign(approval);
      return true;
    }

    // La page de départ et la clé de la fenêtre restent sur leur domaine.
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
    if (frameReturn || destination.popupId) {
      const field = doc.createElement('input');
      field.type = 'hidden';
      field.name = frameReturn ? 'frame_return' : 'popup_return';
      field.value = '1';
      form.append(field);
    }
    doc.body.append(form);
    form.submit();
    return true;
  }

  window.DEADELUSTV_PAYPAL_NAVIGATION = Object.freeze({approvalUrl, openApproval, popupKey, lifetime});

  const location = new URL(window.location.href);
  if (location.origin === gameOrigin && location.pathname === checkoutPath) {
    const transfer = window.document.body?.dataset;
    const approval = approvalUrl(transfer?.paypalApproval);
    if (approval && portalOrigins.has(transfer?.paypalReturnOrigin)) {
      const portal = transfer.paypalReturnOrigin;
      const frameReturn = transfer.paypalFrameReturn === '1';
      const destination = {portal};
      if (frameReturn) destination.frameReturn = true;
      else if (transfer.paypalPopupReturn === '1') destination.popupReturn = true;
      const saved = remember(destination);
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
      && (outcome === 'annule' || saved.frameReturn === true || saved.popupReturn === true)) {
    window.location.replace(saved.portal + '/?soutien=' + outcome);
    return;
  }
  const page = sourcePage(saved?.page);
  const popup = saved?.closeOnCancel === true && !saved.frameReturn && page && window.top === window;
  if (outcome === 'retour' && saved?.frameReturn !== true) {
    if (!popup || !validPopup(saved.popupId)) return;
    // Le signal éphémère ne contient ni paiement ni identité. Seul le serveur confirme le soutien.
    try {
      window.localStorage.setItem(popupKey, saved.popupId);
      window.localStorage.removeItem(popupKey);
    } catch { /* Le retour reste possible si le navigateur bloque le stockage. */ }
  }
  if (popup) {
    try { window.close(); } catch { /* Si la fermeture est bloquée, reprendre la page d’origine. */ }
    if (window.closed) return;
  }
  window.location.replace(page ?? (location.origin === gameOrigin ? '/#/profil' : '/'));
})();
