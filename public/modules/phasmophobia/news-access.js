/* Raccourci privé des News Phasmo. Cache d'affichage commun au menu ;
 * les autorisations de l'éditeur et les RLS restent vérifiées côté serveur.
 */
(() => {
  'use strict';
  const root = document.querySelector('#page-phasmophobia [data-phasma-section="news"]');
  const panel = document.getElementById('phasma-news-editor-access');
  const manage = document.getElementById('phasma-news-editor-link');
  const account = window.DEADELUSTV_AUTH;
  if (!root || !panel || !manage || !account) return;

  let requestId = 0;
  const page = document.getElementById('page-phasmophobia');
  const visible = () => root.open && !page?.hidden && document.visibilityState !== 'hidden';
  function paint() {
    const permissions = account.displayPermissions;
    const allowed = visible() && permissions?.userId === account.userId && permissions?.news === true;
    panel.hidden = !allowed;
    manage.hidden = !allowed;
  }
  async function refresh() {
    const request = ++requestId;
    account.updateDisplayVisibility();
    paint();
    if (!visible()) return;
    try {
      await account.ensureDisplayPermissions();
      if (request === requestId) paint();
    } catch {
      // Échec fermé : le menu Compte reste accessible, aucun accès privé affiché.
      if (request === requestId) { panel.hidden = true; manage.hidden = true; }
    }
  }
  root.addEventListener('toggle', () => { void refresh(); });
  window.addEventListener('deadelustv:auth-change', () => { ++requestId; paint(); });
  window.addEventListener('deadelustv:permissions-change', paint);
  document.addEventListener('visibilitychange', paint);
  if (page) new MutationObserver(() => { void refresh(); }).observe(page, {attributes:true, attributeFilter:['hidden']});
  if (visible()) void refresh();
})();

