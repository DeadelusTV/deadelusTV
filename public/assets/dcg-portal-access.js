// L’adresse #tcg est un fragment du site commun. Le serveur protège le module
// et la reprise de session. Le routeur garde les autres univers accessibles.
(() => {
  'use strict';
  const src = document.currentScript?.dataset.src;
  const waiting = '/dcg-attente?portail=1';
  const onPortal = () => /^#tcg(?:\/|$)/.test(location.hash);
  let generation = 0, timer, loading, active = false;
  function load() {
    if (window.DEADELUSTV_DCG) return Promise.resolve(window.DEADELUSTV_DCG);
    if (!loading) loading = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => window.DEADELUSTV_DCG ? resolve(window.DEADELUSTV_DCG) : reject();
      script.onerror = reject;
      document.head.appendChild(script);
    }).finally(() => { loading = null; });
    return loading;
  }
  function cancel() {
    ++generation;
    active = false;
    clearTimeout(timer);
    window.DEADELUSTV_DCG?.cancel();
  }
  function lock() {
    cancel();
    // L’invitation reste dans le fragment local. Aucun retour vers un domaine fourni par le visiteur.
    location.replace(waiting + (location.hash === '#tcg/jeu' ? '#tcg' : location.hash));
  }
  async function check(run, page, focus) {
    const current = () => run === generation && active && onPortal();
    clearTimeout(timer);
    try {
      const response = await fetch('/api/dcg-portal', {
        cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(6500)
      });
      if (!response.ok || (await response.json())?.is_open !== true) throw Error();
    } catch {
      if (current()) lock();
      return;
    }
    if (!current()) return;
    if (page !== undefined) {
      let portal;
      try { portal = await load(); }
      catch { if (current()) lock(); return; }
      if (!current()) return;
      portal.render(page,focus);
      if (focus) document.querySelector('#page-tcg h1')?.focus({preventScroll:true});
    }
    if (current() && !document.hidden) timer = setTimeout(() => check(run),10000);
  }
  function render(page,focus) {
    active = true;
    void check(++generation,page,focus);
  }
  function resume() {
    if (active && !document.hidden && onPortal()) void check(generation);
  }
  document.addEventListener('visibilitychange',() => document.hidden ? clearTimeout(timer) : resume());
  window.addEventListener('pageshow',event => { if (event.persisted) resume(); });
  window.DCGPortalAccess = Object.freeze({render,cancel});
})();
