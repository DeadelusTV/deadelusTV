/* Cosmetic flags only. No Twitch/PayPal calls, reward claim or metadata-based status. */
(() => {
  'use strict';
  const cards=new Set(),avatars=new Set(),cache=new Map();
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const retryAt = new Map();
  let owner=null,generation=0,timer=null,running=false,queued=false,selfActive=false,membershipsRetryAt=0;
  const uid = () => window.DEADELUSTV_AUTH?.userId || null;
  const points=[[14,15,-.6,4.9],[87,19,-2.4,5.5],[96,63,-1.1,4.6],[53,98,-3.1,5.2],[3,61,-1.9,5.8]];
  function sparks(){
    const layer=document.createElement('span');layer.className='supporter-sparks';layer.setAttribute('aria-hidden','true');
    for(const [x,y,delay,period] of points){const star=document.createElement('span');star.className='supporter-spark';star.style.cssText='--support-x:'+x+'%;--support-y:'+y+'%;--support-delay:'+delay+'s;--support-period:'+period+'s';layer.append(star);}
    return layer;
  }
  function paint(){
    for(const node of avatars){
      if(!node.isConnected){avatars.delete(node);continue;}
      node.setAttribute('data-supporter-active',String(selfActive&&!!uid()));
      if(!node.querySelector('.supporter-sparks'))node.append(sparks());
    }
    for(const card of cards){
      if(!card.isConnected){cards.delete(card);continue;}
      const mystery=(card.getAttribute('image')||'').split('?')[0].endsWith('/viewer-mystery.webp');
      card.setAttribute('supporter-active',String(!mystery&&!!uid()&&cache.get(card.getAttribute('data-supporter-dcg'))?.get(card.getAttribute('model-id'))===true));
    }
  }
  function reset() {
    if (owner === uid()) return;
    owner = uid();
    generation++;
    cache.clear();
    retryAt.clear();
    membershipsRetryAt = 0;
    selfActive = false;
    paint();
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(), 60);
  }
  function cardGroups() {
    const groups = new Map();
    for (const card of cards) {
      const dcg = card.getAttribute('data-supporter-dcg');
      const model = card.getAttribute('model-id');
      if (!card.isConnected || !uuid.test(dcg || '') || !uuid.test(model || '')) continue;
      if (!groups.has(dcg)) groups.set(dcg, new Set());
      groups.get(dcg).add(model);
    }
    return groups;
  }
  function retryAfter(error) {
    const refused = error?.code === '42501' || error?.status === 403;
    return Date.now() + (refused ? 300000 : 60000);
  }
  async function refresh() {
    if (owner !== uid()) { reset(); return; }
    if (!owner || document.hidden || Date.now() < membershipsRetryAt || !window.DCGPortal) return;
    if (running) { queued = true; return; }
    const groups = cardGroups();
    const hasAvatar = [...avatars].some(node => node.isConnected);
    if (!groups.size && !hasAvatar) return;
    running = true;
    const run = generation, actor = owner;
    const current = () => run === generation && actor === uid();
    try {
      const portal = await window.DCGPortal.client();
      if (!current()) return;
      const membership = await portal.portal('memberships');
      if (!current()) return;
      if (!Array.isArray(membership?.items)) throw Error('Appartenances indisponibles');
      const spaces = new Map(membership.items.filter(space => uuid.test(space?.dcg_id || '')).map(space => [space.dcg_id, space]));
      for (const dcg of cache.keys()) if (!spaces.has(dcg)) cache.delete(dcg);
      const officialChannel = window.DEADELUSTV_CONFIG?.twitchBroadcasterId;
      const avatarDcg = hasAvatar && officialChannel ? [...spaces.values()].find(space => space.broadcaster_id === officialChannel)?.dcg_id : null;
      if (avatarDcg && !groups.has(avatarDcg)) groups.set(avatarDcg, new Set());
      if (!avatarDcg) selfActive = false;

      async function readAppearance([dcg, models]) {
        const space = spaces.get(dcg);
        if (!space) { cache.delete(dcg); return; }
        if (Date.now() < (retryAt.get(dcg) || 0)) return;
        try {
          const ids = [...models];
          const flags = new Map();
          let active = false;
          for (let offset = 0; offset < Math.max(1, ids.length); offset += 100) {
            const batch = ids.slice(offset, offset + 100);
            const {data, error} = await portal.scoped(dcg, 'tcg_supporter_appearance', {p_card_ids: batch});
            if (!current()) return;
            if (error) throw error;
            if (data?.owner_id !== actor || data.broadcaster_id !== space.broadcaster_id
                || typeof data.self_active !== 'boolean' || !Array.isArray(data.cards)) throw Error('Statut de soutien invalide');
            active = data.self_active;
            for (const id of batch) flags.set(id, false);
            for (const entry of data.cards) {
              if (batch.includes(entry?.model_id) && typeof entry.active === 'boolean') flags.set(entry.model_id, entry.active);
            }
          }
          cache.set(dcg, flags);
          retryAt.delete(dcg);
          if (dcg === avatarDcg) selfActive = active;
        } catch (error) {
          if (!current()) return;
          cache.delete(dcg);
          retryAt.set(dcg, retryAfter(error));
          if (dcg === avatarDcg) selfActive = false;
        }
      }
      // Les effets restent propres à chaque DCG. Limiter la concurrence dans la galerie.
      const entries = [...groups];
      const batchSize = 3;
      for (let i = 0; i < entries.length && current(); i += batchSize) {
        await Promise.all(entries.slice(i, i + batchSize).map(readAppearance));
      }
      if (current()) paint();
    } catch (error) {
      if (current()) {
        membershipsRetryAt = retryAfter(error);
        cache.clear();
        selfActive = false;
        paint();
      }
    } finally {
      running = false;
      if (queued) { queued = false; schedule(); }
    }
  }
  window.TCGSupport = Object.freeze({
    sparks,
    watchAvatar(node) {
      const added = !avatars.has(node);
      avatars.add(node);
      node.classList.add('supporter-avatar');
      paint();
      if (added) schedule();
    },
    registerCard(card) {
      cards.add(card);
      paint();
      const dcg = card.getAttribute('data-supporter-dcg');
      const model = card.getAttribute('model-id');
      if (uuid.test(dcg || '') && uuid.test(model || '') && !cache.get(dcg)?.has(model)
          && Date.now() >= (retryAt.get(dcg) || 0)) schedule();
    },
    unregisterCard(card) { cards.delete(card); },
    refresh
  });
  window.addEventListener('deadelustv:auth-change', reset);
  window.addEventListener('focus', () => void refresh());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
  setInterval(() => { if (!document.hidden) void refresh(); }, 60000);
  reset();
})();
