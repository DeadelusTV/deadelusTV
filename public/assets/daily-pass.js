/* Contrôleur partagé : présence sur DeadelusTV, consultation seule dans un DCG. */
(() => {
  'use strict';
  const passBoosterCards = 5;
  const standard = [...Array.from({length:8}, (_, i) => ({kind:'dust', amount:(i+1)*5})),
    {kind:'booster', card_count:passBoosterCards, booster_count:1}, {kind:'booster', card_count:passBoosterCards, booster_count:2}];
  const scriptUrl = document.currentScript?.src;
  const iconBase = scriptUrl ? new URL(scriptUrl.includes('/assets/daily-pass.js') ? '../modules/dcg/assets/xp/' : 'assets/xp/', scriptUrl).href : 'assets/xp/';
  let root = null, view = 'details', feedback = '', owner = null, generation = 0;
  let pending = null, snapshot = null, retryAt = 0, verifyAt = 0;
  let bulk = null, onStreak = null;

  // Les crédits automatiques sont déjà effectués côté serveur : cette fenêtre ne fait que les annoncer.
  let autoDialog = null, autoDialogOwner = null, autoNoticeSignature = '';
  function closeAutoDialog() {
    if (autoDialog) {
      if (typeof autoDialog.close === 'function' && autoDialog.open) autoDialog.close();
      autoDialog.remove();
    }
    autoDialog = null;autoDialogOwner = null;autoNoticeSignature = '';
  }
  function showAutoNotices(data) {
    if (!isSite() || !owner || identity().id !== owner) {closeAutoDialog();return;}
    const notices = Array.isArray(data?.auto_notices) ? data.auto_notices.filter(n =>
      Number.isSafeInteger(n.id) && n.id > 0 && (n.kind === 'dust' || n.kind === 'booster')) : [];
    if (!notices.length) {closeAutoDialog();return;}
    const ids = [...new Set(notices.map(n=>n.id))].sort((a,b)=>a-b);
    const signature = owner+':'+ids.join(',');
    if (autoDialog && autoNoticeSignature === signature) return;
    closeAutoDialog();
    const originalOwner=owner;
    const dialog=document.createElement('dialog');
    dialog.className='daily-pass-auto-dialog';
    dialog.setAttribute('aria-labelledby','daily-pass-auto-title');
    const heading=document.createElement('h2');heading.id='daily-pass-auto-title';
    heading.textContent='Récompenses du Pass créditées';
    const intro=document.createElement('p');
    intro.textContent='Ton ancien cycle est terminé. Les récompenses que tu avais gagnées et pas encore récupérées ont été ajoutées automatiquement à ton compte.';
    const list=document.createElement('ul');
    const grouped=new Map();
    for (const item of notices) {
      const cardCount=item.card_count ?? passBoosterCards;
      const key=JSON.stringify([item.login,item.kind,cardCount]);
      const n=grouped.get(key)||{login:String(item.login||'DCG'),kind:item.kind,cardCount,total:0};
      n.total += item.kind==='dust' ? Number(item.amount||0) : Number(item.booster_count||0);
      grouped.set(key,n);
    }
    for (const n of grouped.values()) {
      const li=document.createElement('li');
      li.textContent=n.kind==='dust' ? n.login+' : +'+n.total+' Alkahests' :
        n.login+' : '+n.total+' booster'+(n.total===1?'':'s')+' de '+n.cardCount+' cartes';
      list.append(li);
    }
    const feedback=document.createElement('p');feedback.setAttribute('role','status');
    const button=document.createElement('button');button.type='button';button.textContent='Compris';
    async function acknowledge() {
      if (originalOwner!==owner || identity().id!==originalOwner || button.disabled) return;
      button.disabled=true;feedback.textContent='';
      try {
        const client=await window.DCGPortal.client();
        if (originalOwner!==owner || identity().id!==originalOwner) return;
        const result=await client.functions.invoke('tcg-daily-pass',{body:{action:'ack_auto',notice_ids:ids}});
        if (result.error || result.data?.status!=='acknowledged') throw Error('ack_failed');
        if (autoDialog===dialog) closeAutoDialog();
        notifyOtherTabs();
      } catch {
        if (autoDialog===dialog) {button.disabled=false;feedback.textContent='Impossible de confirmer la lecture. Réessaie pour fermer cette notification.';}
      }
    }
    dialog.addEventListener('cancel',event=>{event.preventDefault();void acknowledge();});
    button.addEventListener('click',()=>{void acknowledge();});
    dialog.append(heading,intro,list,feedback,button);
    document.body.append(dialog);
    autoDialog=dialog;autoDialogOwner=originalOwner;autoNoticeSignature=signature;
    if (typeof dialog.showModal==='function') dialog.showModal();
    else dialog.setAttribute('open','');
  }
  const claimableVisits = data => [...new Map([...(data?.history || []),...(data?.pending_rewards || [])]
    .filter(item => item.id && item.claimable).map(item => [item.id,item])).values()];
  const tabSyncKey = 'dcg:daily-pass-updated';
  let tabSyncPending = false;
  function notifyOtherTabs() {
    // Simple invalidation : aucun solde ni gain reçu d'un onglet ne fait autorité.
    try { window.localStorage.setItem(tabSyncKey, JSON.stringify({owner, nonce:Math.random().toString(36).slice(2)})); }
    catch { /* Stockage bloqué : le retour sur l'onglet relira le serveur. */ }
  }
  function syncOtherTab(event) {
    if (event.key !== tabSyncKey || !isSite() || !owner || identity().id !== owner) return;
    try { if (JSON.parse(event.newValue)?.owner !== owner) return; }
    catch { return; }
    tabSyncPending = true;
    void refresh(true);
  }
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function mineralTexture(seed) {
    const size = 160;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const raster = context.createImageData(size, size);
    function hash(x, y) {
      const raw = Math.sin(x * 127.1 + y * 311.7 + seed * 73.13) * 43758.5453;
      return raw - Math.floor(raw);
    }
    function noise(x, y, scale) {
      const sx = x / scale, sy = y / scale;
      const ix = Math.floor(sx), iy = Math.floor(sy);
      const fx = sx - ix, fy = sy - iy;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      return (hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - v)
        + (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * v;
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cloud = .46 * noise(x, y, 49) + .28 * noise(x, y, 21) + .17 * noise(x, y, 7) + .09 * hash(x, y);
        const veins = Math.pow(Math.max(0, 1 - Math.abs(noise(x + 73, y - 31, 34) - .5) * 6), 5);
        const distance = Math.hypot(x - 80, y - 80) / 113;
        const light = (Math.pow(cloud, 2.4) * 100 + veins * 22) * (.55 + .45 * distance);
        const grain = (hash(x + 20, y + 41) - .5) * 9;
        const p = (y * size + x) * 4;
        raster.data[p] = 5 + light + grain;
        raster.data[p + 1] = 5 + light * .89 + grain;
        raster.data[p + 2] = 7 + light * .73 + grain;
        raster.data[p + 3] = 255;
      }
    }
    context.putImageData(raster, 0, 0);
    for (let i = 0; i < 67; i++) {
      const x = hash(i, 201) * size;
      const y = hash(i, 202) * size;
      if (Math.hypot(x - 80, y - 80) < 28) continue;
      const radius = .25 + hash(i, 203) * .65;
      context.fillStyle = `rgba(242, 229, 194, ${.12 + hash(i, 204) * .5})`;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
      if (i % 17 === 0) {
        const bloom = context.createRadialGradient(x, y, 0, x, y, 7);
        bloom.addColorStop(0, 'rgba(255, 246, 208, .5)');
        bloom.addColorStop(.2, 'rgba(241, 214, 144, .14)');
        bloom.addColorStop(1, 'rgba(241, 214, 144, 0)');
        context.fillStyle = bloom;
        context.fillRect(x - 7, y - 7, 14, 14);
      }
    }
    return canvas.toDataURL('image/png');
  }

  // Décor du ZIP validé : géométrie et rythmes identiques, calculés une fois.
  const mineralCache = new Map(), sparkleCache = new Map(), playedAnimations = new Set();
  const traceDuration = 1550;
  let claimTrace = null;
  let motion = null, motionTimers = [], inView = true, viewObserver = null;
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  function stopMotion() {
    for (const timer of motionTimers) window.clearTimeout(timer);
    motionTimers = []; motion = null;
  }
  function syncVisibility() {
    root?.setAttribute('data-pass-paused', String(!inView || document.visibilityState === 'hidden'));
  }
  function mineral(day) {
    if (!mineralCache.has(day)) mineralCache.set(day, document.createElement ? mineralTexture(day * 7) : null);
    return mineralCache.get(day);
  }
  function sparkles(day) {
    if (sparkleCache.has(day)) return sparkleCache.get(day);
    const seed = day * 193, vertices = [[50,0],[100,50],[50,100],[0,50]];
    const prng = n => {const x = Math.sin(n * 78.23 + 23.48) * 43587.234; return x - Math.floor(x);};
    let stars = '';
    for (let i = 0; i < 16; i++) {
      const edge = Math.floor(i / 4), t = .09 + .82 * prng(seed + i + 20);
      const a = vertices[edge], b = vertices[(edge + 1) % 4];
      const major = prng(seed + i + 540) < .28, dot = !major && prng(seed + i + 100) < .38;
      stars += `<span class="border-spark${major ? ' is-major' : ''}${dot ? ' is-dot' : ''}" style="--xp-x:${a[0] + (b[0]-a[0])*t}%;--xp-y:${a[1] + (b[1]-a[1])*t}%;--xp-star-size:${(major ? 8+prng(seed+i+250)*2 : 2.3+prng(seed+i+350)*3)/238};--xp-period:${2.5+prng(seed+i+70)*4.2}s;--xp-delay:${-prng(seed+i+80)*7}s;--xp-power:${.55+prng(seed+i+90)*.45}"></span>`;
    }
    for (let j = 0; j < 7; j++) {
      const angle = prng(seed+j+1700)*Math.PI*2, radius = .23+.10*prng(seed+j+1770), major = j < 3;
      stars += `<span class="inside-spark${major ? '' : ' is-dot'}" style="--xp-x:${50+Math.cos(angle)*radius*100}%;--xp-y:${50+Math.sin(angle)*radius*100}%;--xp-star-size:${(major ? 7+prng(seed+j+1820)*9 : 2+prng(seed+j+1820)*3.7)/238};--xp-duration:${2.2+prng(seed+j+1900)*4.2}s;--xp-delay:${-prng(seed+j+1920)*6.5}s;--xp-base:${major ? .19 : .34};--xp-peak:${major ? .99 : .85};--xp-glow:${major ? 1 : .5}"></span>`;
    }
    const markup = '<span class="flares" aria-hidden="true"></span><span class="ready-aura" aria-hidden="true"></span><span class="sparkles" aria-hidden="true">'+stars+'</span><span class="claim-flash" aria-hidden="true"></span>';
    sparkleCache.set(day, markup); return markup;
  }
  const boosterText = (count, size) => count+' booster'+(count > 1 ? 's' : '')+' de '+(size ?? passBoosterCards)+' cartes';
  const rewardText = reward => reward.kind === 'dust' ? '+'+reward.amount+' Alkahests' : boosterText(reward.booster_count, reward.card_count);
  function confirmedAnimation(data, traceClaim = false) {
    const target = data?.claimed_visit || data;
    if (bulk || !root || !isSite() || !owner || !Number.isInteger(target?.step) || target.step < 1 || target.step > 10 || target.cycle !== data.cycle || !data.gains?.length || data.status !== 'recorded') return;
    const key = JSON.stringify([owner,target.date,target.cycle,target.step]);
    if (playedAnimations.has(key)) return;
    playedAnimations.add(key);
    if (reducedMotion()) return;
    if (traceClaim) claimTrace = {step:target.step, cycle:data.cycle, date:data.date, startedAt:performance.now()};
    stopMotion(); motion = {step:target.step, key, context:JSON.stringify([owner,data.date,data.cycle,data.step]), stage:'charging'}; render(data);
    motionTimers.push(window.setTimeout(() => {
      if (!root || !motion) return;
      motion.stage = 'settling'; render(snapshot);
      motionTimers.push(window.setTimeout(() => {stopMotion(); render(snapshot);}, 550));
    }, 420));
  }

  const isSite = () => !window.TCGAuth && Boolean(window.DEADELUSTV_AUTH);
  const servicePending = () => isSite() && window.DEADELUSTV_DCG_CONFIG?.dailyPassServiceReady !== true;
  const identity = () => window.TCGAuth ? {id:window.TCGAuth.user?.id || null, client:window.TCGAuth.client}
    : {id:window.DEADELUSTV_AUTH?.userId || null, client:null};

  function readStreak(data) {
    const current = data?.streak_days, best = data?.best_streak_days;
    // L'historique reçu est limité au cycle. Seul le serveur connaît la série complète.
    if (!Number.isSafeInteger(current) || !Number.isSafeInteger(best) || current < 0 || best < current) return null;
    return {current, best};
  }

  function streakIndicators({current, best}) {
    const metric = (label, count, art) => `<div>
      <dt><svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">${art}</svg>${label}</dt>
      <dd><strong>${count}</strong> ${count > 1 ? 'jours' : 'jour'}</dd>
    </div>`;
    const flame = '<path d="M16 2c1 7-11 11-10 19a10 10 0 0 0 20-2c0-3-1-6-4-9 0 3-1 5-3 6 2-6 0-11-3-14Z"/><path fill="currentColor" d="M16 16c0 3-4 5-4 8a4 4 0 0 0 8 0c0-3-2-4-4-8Z"/>';
    const cup = '<path d="M8 4h16v6c0 7-4 11-8 11s-8-4-8-11ZM8 7H3c0 6 2 9 7 9M24 7h5c0 6-2 9-7 9M16 21v3q0 4-5 4h10q-5 0-5-4"/><path fill="currentColor" d="m16 8 1.2 2.8L20 12l-2.8 1.2L16 16l-1.2-2.8L12 12l2.8-1.2Z"/>';
    return '<dl class="pass-streaks" aria-label="Jours consécutifs de présence">'+
      metric('Série en cours', current, flame)+metric('Record personnel', best, cup)+'</dl>';
  }

  function render(data, message = feedback) {
    feedback = message;
    if (!root) return;
    const preparation = servicePending() || ['disabled','configuration_pending','unavailable'].includes(data?.status);
    const step = owner && !preparation && Number.isInteger(data?.step) && data.step >= 1 && data.step <= 10 ? data.step : 0;
    const rewards = data?.rewards?.length === 10 ? data.rewards : standard;
    const title = preparation ? 'Bientôt disponible' : !owner ? 'Ton premier jour t’attend' :
      data?.status === 'not_registered' ? 'Rejoins un DCG pour commencer' : step ? 'Jour '+step+' sur 10' :
      data ? 'Ton prochain cycle commence ici' : 'Vérification de ta progression…';
    if (!isSite()) {
      root.hidden = !owner;
      root.innerHTML = owner ? '<section class="daily-pass daily-pass--compact"><div><h2>Connexion Pass</h2><p>'+escape(title)+
        ' · Ta présence quotidienne se valide sur le site DeadelusTV.</p></div><a class="daily-pass-site-link" href="https://deadelustv.pages.dev/#tcg/mon-compte">Détails de mon Pass →</a><button type="button" data-daily-pass-refresh>Actualiser</button></section>' : '';
      return;
    }
    // Un numéro de présence n'est pas un reçu. Les coches utilisent uniquement
    // l'historique serveur ou la confirmation des gains du jour courant.
    const history = step && Array.isArray(data?.history) ? data.history : [];
    const individual = data?.claim_mode === 'per_visit';
    const todayClaimed = step > 0 && ((data?.channels || []).some(c => c.status === 'claimed') || data?.gains?.length > 0);
    const todayReady = step > 0 && !todayClaimed && (data?.channels || []).some(c => ['eligible','verification_required'].includes(c.status));
    const states = rewards.map((reward, i) => {
      const day = i+1, receipt = history.find(item => item.step === day && day <= step);
      const collected = Boolean(individual ? receipt?.claimed : receipt?.claimed || day === step && todayClaimed);
      const ready = individual ? Boolean(receipt?.id && receipt.claimable) : day === step && todayReady;
      const visited = day <= step, pulse = day === motion?.step ? motion.stage : null;
      const detail = collected ? 'récompense reçue' : ready ? 'gain à vérifier' : visited ? 'présence enregistrée' : 'à venir';
      return {day, visitId:individual ? receipt?.id : null, reward:receipt?.reward || reward, collected, ready, visited, pulse, detail};
    });
    // Reprendre le tracé au même instant quand les effets existants redessinent les losanges.
    const traceElapsed = claimTrace && claimTrace.cycle === data?.cycle && claimTrace.date === data?.date
      ? performance.now() - claimTrace.startedAt : traceDuration;
    const days = states.map(({day,visitId,reward,collected,ready,visited,pulse,detail}, index) => {
      const texture = mineral(day), state = day === step ? 'current' : visited ? 'complete' : 'upcoming';
      const classes = ['day','daily-pass-day','daily-pass-day--'+state];
      if (visited) classes.push('is-on');
      if (pulse === 'charging') classes.push('is-ready','is-claiming');
      else if (collected) classes.push('is-collected');
      else if (ready) classes.push('is-ready');
      if (pulse === 'settling') classes.push('is-settling');
      const dayNumber = '<span class="day-number" aria-hidden="true">J'+day+'</span>';
      const dayControl = ready
        ? '<button class="claim-hit" type="button" data-daily-pass-claim'+(visitId ? ' data-visit-id="'+escape(visitId)+'"' : '')+' data-reward-day="'+day+'" aria-label="Récupérer la récompense du jour '+day+'"'+(pending || bulk ? ' disabled aria-busy="true"' : '')+'>'+dayNumber+'</button>'
        : dayNumber;
      const linked = Boolean(states[index-1]?.collected);
      const drawing = day === claimTrace?.step && traceElapsed < traceDuration;
      if (collected && linked) classes.push('has-trace-link');
      if (collected && drawing) classes.push('is-drawing');
      const outline = collected ? '<svg class="day-trace-outline" viewBox="0 0 100 100" focusable="false">'+
        '<path pathLength="1" vector-effect="non-scaling-stroke" d="M0 100V0H100"/>'+
        '<path pathLength="1" vector-effect="non-scaling-stroke" d="M0 100H100V0"/></svg>' : '';
      const trail = collected ? '<span class="day-trace" aria-hidden="true">'+
        (linked ? '<span class="day-trace-link"></span>' : '')+
        (day < states.length && !states[index+1].collected ? '<span class="day-trace-tail"></span>' : '')+'</span>' : '';
      const style = (texture ? '--mineral:url('+texture+');' : '')+(drawing ? '--pass-trace-delay:-'+traceElapsed+'ms;' : '');
      return '<li class="'+classes.join(' ')+'" data-day="'+day+'"'+(visitId ? ' data-pass-visit="'+escape(visitId)+'"' : '')+(day === step ? ' aria-current="step"' : '')+
        ' aria-label="Jour '+day+' : '+escape(rewardText(reward))+' — '+detail+'"'+(style ? ' style="'+style+'"' : '')+
        '><span class="diamond" aria-hidden="true">'+outline+'</span>'+dayControl+sparkles(day)+trail+'</li>';
    }).join('');
    const rewardList = states.map(({day,visitId,reward,detail,ready}) => '<li aria-label="Jour '+day+' : '+escape(rewardText(reward))+' — '+detail+'" title="'+escape(rewardText(reward))+'">'+
      (ready ? '<button class="daily-pass-reward-claim" type="button" data-daily-pass-claim'+(visitId ? ' data-visit-id="'+escape(visitId)+'"' : '')+' data-reward-day="'+day+'" aria-label="Récupérer la récompense du jour '+day+'"'+(pending || bulk ? ' disabled aria-busy="true"' : '')+'>' : '')+
      '<img src="'+escape(iconBase+(reward.kind === 'dust' ? 'dcg-alkahest-256.webp' : 'dcg-booster-256.webp'))+'" alt="" width="36" height="36" aria-hidden="true">'+
      '<strong aria-hidden="true">'+escape(reward.kind === 'dust' ? '+'+reward.amount : '×'+reward.booster_count)+'</strong>'+(ready ? '</button>' : '')+'</li>').join('');
    const stateText = preparation ? 'Le Pass est en préparation. Les récompenses ne sont pas encore activées.' :
      !owner ? 'Connecte-toi sur DeadelusTV pour commencer ton cycle personnel.' :
      data?.status === 'not_registered' ? 'Rejoins un DCG pour recevoir ses récompenses quotidiennes.' :
      step ? 'Ta présence du jour est enregistrée. Retrouve les gains confirmés dans tes DCG.' :
      'Ta progression sera affichée après ta première présence.';
    const focusTarget = root.contains?.(document.activeElement) && document.activeElement?.closest?.('[data-daily-pass-claim], [data-daily-pass-claim-all], [data-daily-pass-refresh]');
    const focusedDay = focusTarget?.closest?.('[data-day]')?.dataset.day;
    const focusedVisit = focusTarget?.dataset?.visitId;
    const bulkFocused = focusTarget?.hasAttribute?.('data-daily-pass-claim-all');
    const trackFocused = root.contains?.(document.activeElement) && document.activeElement?.matches?.('.day-track');
    const restoreFocus = () => {
      if (focusTarget || trackFocused) ((bulkFocused ? root.querySelector('[data-daily-pass-claim-all]') : null) || (focusedVisit ? root.querySelector('[data-pass-visit="'+focusedVisit+'"] button') : null) || (focusedDay ? root.querySelector('[data-day="'+focusedDay+'"] button') : null) || root.querySelector('.day-track'))?.focus({preventScroll:true});
    };
    const streak = owner && !preparation && data?.status !== 'not_registered' ? readStreak(data) : null;
    const indicators = streak ? streakIndicators(streak) : '';
    onStreak?.(owner, streak);
    const progression = indicators+'<div class="daily-pass-scroll" tabindex="0" role="region" aria-label="Les dix jours du Pass"><ol class="day-track daily-pass-days" tabindex="-1" aria-label="Progression sur dix jours" style="--lit-width:'+Math.max(0,(step-1)*10)+'%;--lit-opacity:'+(step > 1 ? 1 : 0)+'">'+days+'</ol></div>';
    const older = owner && individual && Array.isArray(data.pending_rewards) ? data.pending_rewards : [];
    const backlog = older.length ? '<section class="daily-pass-pending" aria-label="Récompenses des cycles précédents"><h3>Récompenses à récupérer</h3><p>Les jours validés des cycles précédents restent disponibles. Chaque clic récupère une seule récompense.</p><ul>'+older.map(item=>
      '<li data-pass-visit="'+escape(item.id)+'"><span>Cycle '+escape(item.cycle)+' · J'+escape(item.step)+' · '+escape(item.date)+'<strong>'+escape(rewardText(item.reward))+'</strong></span>'+
      (item.claimable ? '<button type="button" data-daily-pass-claim data-visit-id="'+escape(item.id)+'" data-reward-day="'+escape(item.step)+'" aria-label="Récupérer la récompense J'+escape(item.step)+' du '+escape(item.date)+'"'+(pending || bulk ? ' disabled aria-busy="true"' : '')+'>Récupérer</button>' : '<span>Conditions d’accès à vérifier</span>')+'</li>').join('')+'</ul></section>' : '';
    const allButton = owner && individual ? '<div class="daily-pass-actions"><button type="button" class="daily-pass-claim-all" data-daily-pass-claim-all'+(pending || bulk || !claimableVisits(data).length ? ' disabled' : '')+(bulk ? ' aria-busy="true"' : '')+'>'+(bulk ? 'Récupération en cours…' : 'Tout récupérer')+'</button></div>' : '';
    root.hidden = false;
    if (view === 'progress') {
      root.innerHTML = '<section class="daily-pass daily-pass--visual daily-pass--progress" aria-label="Connexion Pass"><div class="pass-surface">'+progression+
        '<p class="daily-pass-sr" role="status" aria-live="polite">'+escape(title)+'. '+escape(stateText)+(message ? ' '+escape(message) : '')+'</p></div></section>';
      restoreFocus(); syncVisibility(); return;
    }
    root.innerHTML = '<section class="daily-pass daily-pass--visual pass-frame" aria-label="Pass de connexion quotidienne"><div class="pass-surface">'+
      '<header class="daily-pass-heading"><div><h2 class="pass-heading">CONNEXION PASS</h2><p class="pass-subtitle">Ton rendez-vous quotidien</p></div><span class="daily-pass-state">'+escape(title)+'</span></header>'+
      progression+
      '<ol class="daily-pass-rewards" aria-label="Récompenses de chaque jour">'+rewardList+'</ol>'+
      allButton+
      ((data?.supporter_bonus || data?.donor_bonus)?.enabled && (data.supporter_bonus || data.donor_bonus).active && owner && !preparation ? '<p class="daily-pass-supporter">Bonus soutien actif · Toutes les récompenses quotidiennes du Connexion Pass sont doublées du jour 1 au jour 10.</p>' : '')+
      (data?.supporter_bonus?.subscriber_enabled && !data.supporter_bonus.active && owner && !preparation ? '<p class="daily-pass-supporter">Un abonnement Twitch à DeadelusTV ou un soutien de 1 € par mois via PayPal double tes récompenses du jour 1 au jour 10. Même en cumulant les deux, le bonus reste limité à ×2.</p>' : '')+
      backlog+
      '<p class="daily-pass-feedback" role="status" aria-live="polite">'+escape(message)+'</p></div></section>';
    restoreFocus();
    syncVisibility();
  }

  async function refresh(force = false, claim = false, visitId = null, batchToken = null) {
    const session = identity();
    if (session.id !== owner) {
      stopMotion(); claimTrace = null; playedAnimations.clear(); closeAutoDialog(); owner = session.id; ++generation; snapshot = null; pending = null; bulk = null; retryAt = 0; verifyAt = 0; tabSyncPending = false;
      render(null, '');
    }
    if (!owner || document.visibilityState === 'hidden' || pending || bulk && batchToken !== bulk || !force && Date.now() < retryAt) return;
    if (claim && snapshot?.claim_mode === 'per_visit' && !visitId) return;
    if (servicePending()) {snapshot = {status:'configuration_pending'}; retryAt = Date.now()+300000; render(snapshot, ''); return;}
    tabSyncPending = false;
    const request = {generation, id:owner}; pending = request;
    for (const button of root?.querySelectorAll?.('[data-daily-pass-claim], [data-daily-pass-claim-all], [data-daily-pass-refresh]') || []) {button.disabled = true; button.setAttribute('aria-busy','true');}
    const current = () => request.generation === generation && identity().id === request.id;
    try {
      const client = session.client || await window.DCGPortal.client();
      if (!current()) return;
      // L'Edge Function du site vérifie origine et JWT. Le jeu n'appelle jamais une attribution.
      const read = () => isSite() ? client.functions.invoke('tcg-daily-pass', {body:claim ? {action:'claim',...(visitId ? {visit_id:visitId} : {})} : {}}) : client.rpc('tcg_daily_pass_status');
      let result = await read();
      if (!current()) return;
      if (isSite() && !result.error && result.data?.channels?.some(c => c.status === 'verification_required') && Date.now() >= verifyAt) {
        verifyAt = Date.now()+300000;
        try {
          const check = await client.functions.invoke(isSite() ? 'tcg-daily-pass' : 'tcg-twitch-sync', {body:{action:'verify_follow'}});
          if (!current()) return;
          if (!check.error && check.data?.ok && !check.data.failed_count && !check.data.skipped) {
            const refreshed = await read();
            if (!current()) return;
            if (!refreshed.error && refreshed.data) result = {...refreshed, data:{...refreshed.data,
              gains:[...(result.data.gains || []), ...(refreshed.data.gains || [])]}};
          }
        } catch { /* Une erreur Twitch laisse la vérification en attente. */ }
      }
      if (result.error) {
        if (['PGRST202','42883'].includes(result.error.code) || result.error.context?.status === 404) {
          stopMotion(); snapshot = {status:'unavailable'}; retryAt = Date.now()+300000; render(snapshot, ''); return;
        }
        throw result.error;
      }
      if (!result.data?.status) throw Error('Réponse incomplète');
      snapshot = result.data;
      if (motion && (motion.context !== JSON.stringify([owner,snapshot.date,snapshot.cycle,snapshot.step]) || ['disabled','configuration_pending'].includes(snapshot.status))) stopMotion();
      if (isSite() && ['disabled','configuration_pending'].includes(snapshot.status)) {
        const status = await client.rpc('tcg_daily_pass_status');
        if (!current()) return;
        if (!status.error && status.data) snapshot = status.data;
      }
      retryAt = Date.now()+(['disabled','configuration_pending','unavailable'].includes(snapshot.status) ? 300000 : 60000);
      const gains = isSite() ? snapshot.gains || [] : [], grouped = new Map();
      for (const gain of gains) {
        const key = JSON.stringify([gain.broadcaster_id || gain.login,gain.kind,gain.card_count ?? passBoosterCards]);
        const entry = grouped.get(key) || {...gain, quantity:0}; entry.quantity++; grouped.set(key,entry);
      }
      const message = [...grouped.values()].map(g => g.kind === 'dust' ? '+'+g.amount+' Alkahests chez '+g.login :
        boosterText(g.quantity, g.card_count)+' chez '+g.login).join(' · ');
      const alreadyClaimed = claim && !gains.length && (snapshot.claimed_visit ? snapshot.claimed_visit.claimed : snapshot.channels?.some(c => c.status === 'claimed'));
      render(snapshot, message || (snapshot.status === 'supporter_verification_required' ? 'Impossible de vérifier ton sub DeadelusTV pour le moment. Ta récompense reste à récupérer ; réessaie dans quelques instants.' : '') || (alreadyClaimed ? 'Récompense déjà récupérée.' : ''));
      if (!batchToken && !claim) showAutoNotices(snapshot);
      if (!batchToken) confirmedAnimation(snapshot, claim);
      if (gains.length && !batchToken) {
        window.dispatchEvent(new CustomEvent('tcg:daily-pass-change', {detail:{gains,visit:snapshot.claimed_visit}}));
        if (gains.some(g => g.kind === 'dust')) window.dispatchEvent(new Event('tcg:dust-change'));
        if (claim) notifyOtherTabs();
      }
      return snapshot;
    } catch {
      if (current()) {retryAt = Date.now()+30000; render(snapshot, 'Impossible de vérifier ta progression pour le moment. Une nouvelle tentative sera faite automatiquement.');}
    } finally {if (pending === request) {pending = null;
      for (const button of root?.querySelectorAll?.('[data-daily-pass-claim], [data-daily-pass-claim-all], [data-daily-pass-refresh]') || []) {
        button.disabled = Boolean(bulk) || button.hasAttribute('data-daily-pass-claim-all') && !claimableVisits(snapshot).length;
        if (!bulk) button.removeAttribute('aria-busy');
      }
      // Un signal reçu pendant une ancienne lecture impose une nouvelle lecture
      // après sa fin, sans transformer cette synchronisation en demande de gain.
      if (tabSyncPending) void refresh(true);
    }}
  }
  async function collectAll() {
    if (!owner || bulk || pending || snapshot?.claim_mode !== 'per_visit') return;
    const task = {id:owner,generation}; bulk = task;
    const current = () => bulk === task && identity().id === task.id && generation === task.generation;
    const gains = []; let count = 0, interrupted = false;
    render(snapshot, 'Vérification des récompenses à récupérer…');
    try {
      const fresh = await refresh(true, false, null, task);
      if (!current()) return;
      if (!fresh) {interrupted = true; return;}
      const visits = claimableVisits(fresh);
      for (const visit of visits) {
        if (!current()) return;
        const result = await refresh(true, true, visit.id, task);
        if (!current()) return;
        if (!result || result.status === 'supporter_verification_required') {interrupted = true; break;}
        if (result.gains?.length) {gains.push(...result.gains); count++;}
      }
    } finally {
      if (current()) {
        snapshot = {...snapshot,gains:[]};
        bulk = null;
        render(snapshot, interrupted ? (count ? count+' récompense(s) récupérée(s). ' : '')+'Récupération interrompue ; les récompenses restantes peuvent être réessayées.' :
          count ? count+' récompense'+(count > 1 ? 's' : '')+' récupérée'+(count > 1 ? 's' : '')+'.' : 'Aucune nouvelle récompense à récupérer.');
        if (gains.length) {
          window.dispatchEvent(new CustomEvent('tcg:daily-pass-change', {detail:{gains,bulk:true}}));
          if (gains.some(g => g.kind === 'dust')) window.dispatchEvent(new Event('tcg:dust-change'));
          notifyOtherTabs();
        }
        if (tabSyncPending) void refresh(true);
      }
    }
  }
  const onClick = event => {
    if (event.target.closest('[data-daily-pass-claim-all]')) {if (isSite()) void collectAll(); return;}
    const claimButton = event.target.closest('[data-daily-pass-claim]');
    if (claimButton) {if (isSite()) void refresh(true, true, claimButton.dataset.visitId || null); return;}
    if (event.target.closest('[data-daily-pass-refresh]')) void refresh(true);
  };
  function mount(element, options = {}) {
    stopMotion(); viewObserver?.disconnect(); inView = true;
    view = options.view === 'progress' ? 'progress' : 'details';
    onStreak = element && typeof options.onStreak === 'function' ? options.onStreak : null;
    if (root && root !== element) {root.removeEventListener('click',onClick); root.replaceChildren(); root.hidden = true;}
    root = element || null;
    if (root) {root.removeEventListener('click',onClick); root.addEventListener('click',onClick); render(snapshot);
      if (typeof IntersectionObserver !== 'undefined') {
        viewObserver ||= new IntersectionObserver(entries => {inView = entries.some(entry => entry.isIntersecting); syncVisibility();});
        viewObserver.observe(root);
      }
      confirmedAnimation(snapshot);}
  }
  window.DCGDailyPass = Object.freeze({mount, unmount:() => mount(null), refresh:() => refresh(true)});
  mount(document.getElementById('daily-pass-root'));
  window.addEventListener('tcg:auth-change', () => {void refresh();});
  window.addEventListener('deadelustv:auth-change', () => {void refresh();});
  window.addEventListener('tcg:viewer-change', () => {if (snapshot?.status === 'not_registered') void refresh(true);});
  window.addEventListener('storage', syncOtherTab);
  window.addEventListener('focus', () => {void refresh(true);});
  document.addEventListener('visibilitychange', () => {syncVisibility(); if (document.visibilityState !== 'hidden') void refresh(true);});
  window.setInterval(() => {void refresh();}, 60000);
  void refresh();
})();
