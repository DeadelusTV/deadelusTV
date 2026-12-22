// Avant le premier affichage, le portail ne doit pas recouvrir une partie en cours.
(() => {
  const page=location.hash;
  if(page!=='#tcg/jeu'&&!/^#tcg\/(ouvrir|rejoindre)\//.test(page))return;
  const root=document.documentElement;
  root.setAttribute('data-dcg-opening','');
  // Si les scripts différés ne chargent pas, laisser le site accessible.
  setTimeout(()=>root.removeAttribute('data-dcg-opening'),15000);
})();
