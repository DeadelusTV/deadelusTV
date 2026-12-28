// Avant le premier affichage, le portail ne doit pas recouvrir une partie en cours.
(() => {
  const page=location.hash;
  // Ne pas demander les fonds de l’accueil pendant l’analyse du HTML.
  // Après les scripts différés, le routeur a pris la main ou l’accueil redevient accessible.
  if(page==='#tcg'||page.startsWith('#tcg/')){
    document.documentElement.setAttribute('data-dcg-entry','');
    document.addEventListener('DOMContentLoaded',()=>document.documentElement.removeAttribute('data-dcg-entry'),{once:true});
  }
  if(page!=='#tcg/jeu'&&!/^#tcg\/(ouvrir|rejoindre)\//.test(page))return;
  const root=document.documentElement;
  root.setAttribute('data-dcg-opening','');
  // Si les scripts différés ne chargent pas, laisser le site accessible.
  setTimeout(()=>root.removeAttribute('data-dcg-opening'),15000);
})();
