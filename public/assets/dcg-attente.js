/* Répétition isolée. Aucun SDK d'authentification ni chargement du jeu ici. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const countdown = byId('countdown'), message = byId('message'), phase = byId('phase');
  const initialMessage = message.textContent, initialPhase = phase.textContent;
  const cells = [...countdown.querySelectorAll('strong')];
  const date = countdown.querySelector('time');
  const format = new Intl.DateTimeFormat('fr-FR', {
    timeZone:'Europe/Paris', weekday:'long', day:'numeric', month:'long', year:'numeric',
    hour:'2-digit', minute:'2-digit'
  });
  const motion = byId('motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function updateMotion() {
    motion.hidden = reduced.matches;
    const label = document.body.classList.contains('paused') ? 'Reprendre les animations' : 'Suspendre les animations';
    motion.title = label;
    motion.setAttribute('aria-label', label);
  }
  motion.addEventListener('click', () => {
    document.body.classList.toggle('paused');
    updateMotion();
  });
  reduced.addEventListener('change', updateMotion);
  updateMotion();

  const channel = window.DEADELUSTV_CONFIG?.twitch;
  if (channel) byId('twitch').href = channel;
  const host = location.hostname;
  if (!['localhost','127.0.0.1','deadelustv.pages.dev'].includes(host) && !host.endsWith('.deadelustv.pages.dev')) return;

  // Même clé anonyme publique que site-auth.js. Ne jamais transmettre de session Viewer.
  const PUBLISHABLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk1MTAzMDYzLCJleHAiOjE5NTI3ODMwNjN9.njBxU87Atz3dzMAV0dRldOB4mmSMeU4ZltVGq3cy1EQ';
  const endpoint = 'https://supabase.deadelustv.com/rest/v1/rpc/dcg_preview_status';
  let tick, poll, request, deadline, shownPhase;
  function paint() {
    clearTimeout(tick);
    const remaining = deadline === null ? null : Math.max(0, deadline - performance.now());
    const state = remaining === null ? 'waiting' : remaining > 0 ? 'counting' : 'reveal';
    if (shownPhase !== state) {
      shownPhase = state;
      countdown.hidden = state !== 'counting';
      phase.textContent = state === 'reveal' ? 'Place à la révélation' : initialPhase;
      message.textContent = state === 'reveal'
        ? 'Le décompte est terminé. Le portail s’ouvrira ici quand Deadelus donnera le signal en direct.'
        : state === 'counting' ? 'Rendez-vous sur Twitch pour découvrir le jeu en direct avec Deadelus.' : initialMessage;
    }
    if (state !== 'counting') return;
    const seconds = Math.ceil(remaining / 1000);
    const units = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
    countdown.classList.toggle('long-delay', units[0] > 999);
    cells.forEach((cell,i) => {
      const value = String(units[i]).padStart(2,'0');
      if (cell.textContent !== value) cell.textContent = value;
    });
    tick = setTimeout(paint, Math.max(16, remaining - (seconds-1)*1000));
  }
  async function check() {
    clearTimeout(poll);
    if (request || document.hidden) return;
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 6500);
    let retry = 5000;
    try {
      const response = await fetch(endpoint, {
        method:'POST', body:'{}', credentials:'omit', cache:'no-store', redirect:'error',
        signal:controller.signal, headers:{'Content-Type':'application/json', apikey:PUBLISHABLE_KEY,
          Authorization:'Bearer '+PUBLISHABLE_KEY}
      });
      if (!response.ok) throw Error();
      const row = await response.json();
      if (request !== controller || controller.signal.aborted || document.hidden) return;
      const instant = value => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
      if (row?.scope !== 'preview' || typeof row.is_open !== 'boolean' || !instant(row.server_ms)
          || !(row.reveal_ms === null || instant(row.reveal_ms))) throw Error();
      // Seul le feu vert explicite du serveur peut déclencher cette navigation.
      if (row.is_open === true) {
        clearTimeout(tick);
        retry = 0;
        location.replace('/#tcg');
        return;
      }
      deadline = row.reveal_ms === null ? null : performance.now() + row.reveal_ms - row.server_ms;
      if (row.reveal_ms !== null) {
        const when = new Date(row.reveal_ms);
        date.dateTime = when.toISOString();
        const text = format.format(when);
        date.textContent = text[0].toUpperCase()+text.slice(1)+' (Paris)';
      }
      paint();
    } catch {
      // Une panne ne modifie ni la dernière date fiable ni le droit d'ouvrir.
      retry = 10000;
    } finally {
      clearTimeout(timeout);
      if (request === controller) {
        request = null;
        if (!document.hidden && retry) poll = setTimeout(check, retry);
      }
    }
  }
  function stop() {
    clearTimeout(poll);
    clearTimeout(tick);
    request?.abort();
    request = null;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else { if (deadline != null) paint(); check(); }
  });
  window.addEventListener('online', check);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', event => { if (event.persisted) check(); });
  check();
})();
