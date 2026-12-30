(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const root=document.getElementById('dcg-portal-root');if(!root)return;
  const config=window.DEADELUSTV_DCG_CONFIG;
  let accountSection='accueil';
  let invitation=null;
  const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
  let currentPage=null,generation=0,accountUser=null,accountLoading=false,accountError=false;
  let latestStatsRequest=0;
  let xpWidget=null,xpHost=null,xpUser=null;
  let stockWidget=null,stockHost=null,stockUser=null,stockKey=null,stopHomeDaily=()=>{};
  function clearStocks(){stopHomeDaily();stopHomeDaily=()=>{};stockWidget?.destroy();stockWidget=null;stockHost=null;stockUser=null;stockKey=null;}
  let liveWidget=null,liveHost=null,liveUser=null,liveKey=null;
  function clearLive(){liveWidget?.destroy();liveWidget=null;liveHost=null;liveUser=null;liveKey=null;}
  let passGainRequest=null,stopPassGain=()=>{};
  function clearPassGain(){passGainRequest=null;stopPassGain();stopPassGain=()=>{};}
  let mySpaces=[],myLoading=false,myError=false,signedInHint=false;
  // Annuaire des espaces réellement raccordés. Ajouter un streamer demandera
  // aussi son routage et son isolation serveur ; cette liste ne crée aucun DCG.
  const safeUrl=value=>{try{const url=new URL(value,location.href||'https://deadelustv.pages.dev/');return ['https:','http:'].includes(url.protocol)?url.href:'';}catch{return '';}};
  let discovery = null, discoveryRequest = null;
  const pages = ['accueil', 'regles', 'mon-compte', 'collections-communes'];
  const titles = {accueil:'Accueil', regles:'Règles du jeu', 'mon-compte':'Mon compte', 'collections-communes':'Collections communes'};
  const tabTitles={
    accueil:'DCG — DeadelusTV',regles:'Les règles du jeu — DCG','mon-compte':'Mon compte — DCG',
    constellations:'Mes constellations — DCG',cartes:'Toutes mes cartes — DCG',
    'collections-communes':'Collections communes — DCG',rejoindre:'Invitation — DCG',ouvrir:'Accès au jeu — DCG'
  };
  const heading = (tag, title, copy) => `<header class="portal-heading"><div class="bread">${tag}</div><h1>${title}</h1>${copy ? `<p>${copy}</p>` : ''}</header>`;
  const badge = '<span class="portal-status">À venir</span>';
  const pass = () => '<section id="daily-pass-root" aria-label="État du Connexion Pass"></section>';
  const ordered = () => [...mySpaces].sort((a,b) => a.name.localeCompare(b.name, 'fr', {sensitivity:'base'}));
  const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr').trim();
  const searchStates=new WeakMap(),directoryStates=new WeakMap();
  function searchResults(query='',forCard=false){
    const term=normalize(query);
    const found=(discovery||[]).filter(space=>normalize(space.name).includes(term)).sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));
    const empty=!discovery?.length?discoveryStatus():'Aucun streamer ne correspond à ta recherche.';
    return found.length?'<ul class="portal-streamer-results">'+found.map(space=>`<li><a class="portal-streamer-result" href="${esc(space.href)}${forCard?'/carte':''}" data-portal-search-result="${esc(space.id)}"><img src="${esc(space.avatar)}" alt="" width="48" height="48" loading="lazy" referrerpolicy="no-referrer"><span>${esc(space.name)}${currentPage==='regles'&&space.launched===false?'<br><small>En préparation</small>':''}</span><span aria-hidden="true">↗</span></a></li>`).join('')+'</ul>':'<p class="portal-search-empty" role="status">'+empty+'</p>';
  }
  const searchDialog=()=>`<dialog class="portal-streamer-search" data-portal-search-dialog aria-labelledby="dcg-search-title" aria-describedby="dcg-search-description"><div class="portal-streamer-search-heading"><h2 id="dcg-search-title">Rechercher un streamer</h2><button class="portal-streamer-search-close" type="button" data-portal-search-close aria-label="Fermer la recherche">×</button></div><p id="dcg-search-description"></p><form class="portal-search" role="search" data-portal-search-form><label for="dcg-search">Nom du streamer</label><input id="dcg-search" type="search" maxlength="80" autocomplete="off" placeholder="Rechercher un streamer…" data-portal-search autofocus></form><div class="portal-streamer-search-results" data-portal-search-results aria-live="polite" aria-relevant="additions text">${searchResults()}</div></dialog>`;
  function openSearch(trigger){
    const dialog=root.querySelector('[data-portal-search-dialog]');
    if(!dialog||dialog.open)return;
    const forCard=trigger.dataset.portalRulesSearch==='carte';
    searchStates.set(dialog,{trigger,restore:true,forCard});
    dialog.querySelector('#dcg-search-description').textContent=forCard
      ? 'Choisis le DCG de ta carte. Si tu n’en fais pas encore partie, tu pourras d’abord le rejoindre. Si ton DCG n’apparaît pas, retrouve-le dans « Mes DCG ».'
      : 'Retrouve les DCG de l’annuaire public dont les inscriptions sont ouvertes.';
    dialog.showModal();
    void loadDiscovery();
    const field=dialog.querySelector('[data-portal-search]');
    updateSearch(field);
    field.focus();
  }
  function closeSearch(restore=true){const dialog=root.querySelector('[data-portal-search-dialog]');if(!dialog?.open)return;const saved=searchStates.get(dialog);if(saved)saved.restore=restore;dialog.close();}
  const stockMarkup=space=>'<div class="portal-space-stock" aria-live="polite"><span data-portal-stock-target="booster">Boosters : <strong data-portal-stock="booster">'+(space.launched?'…':'—')+'</strong></span><span data-portal-stock-target="alkahest">Alkahests : <strong data-portal-stock="alkahest">'+(space.launched?'…':'—')+'</strong></span></div>';
  function directory() {
    if(myLoading)return '<p class="portal-empty" role="status">Recherche de tes DCG…</p>';
    if(myError)return '<div class="portal-empty" role="status"><p>Impossible de charger tes DCG pour le moment.</p><button class="button-outline" type="button" data-spaces-retry>Réessayer</button></div>';
    if(!accountUser)return '<div class="portal-empty"><p>Connecte-toi avec Twitch pour retrouver les DCG où tu joues.</p><button class="button-outline" type="button" data-portal-login>Se connecter avec Twitch</button></div>';
    if(!mySpaces.length)return '<p class="portal-empty">Tu n’as encore aucun DCG à ton actif.</p>';
    const destination=space=>space.launched?space.href:space.owner?window.DCGSession.href(null,'streamer',{commencer:'1'}):window.DCGSession.href(space.id,'profil',{dcgCode:space.dcgCode});
    return ordered().map(space => `<a class="portal-space" href="${esc(destination(space))}" data-dcg="${esc(space.id)}"><div class="portal-space-face"><div class="portal-space-avatar"><img src="${esc(space.avatar)}" alt="" referrerpolicy="no-referrer" width="96" height="96"><span class="portal-space-live" data-portal-live="${esc(space.broadcasterId)}" hidden>En live</span></div><div class="portal-space-copy"><span class="portal-space-status">${esc(space.status||'')}</span><h3>${esc(space.name)}</h3><p>Ses cartes, ses moments, sa communauté.</p></div><div class="portal-space-level"${space.xpMarkup?'':' role="status" aria-label="'+esc(space.xpUnavailable?'Niveau momentanément indisponible':'Lecture de ton niveau')+'" aria-busy="'+!space.xpUnavailable+'"'}>${space.xpMarkup||'<span class="portal-space-level-placeholder" aria-hidden="true">'+(space.xpUnavailable?'—':'…')+'</span>'}</div>${stockMarkup(space)}</div></a>`).join('');
  }
  function discoveryUrl(value) {
    if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return null;
    try {
      const url = new URL(value);
      return url.hostname && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }
  function discoveryStatus() {
    if (discoveryRequest) return 'Chargement de l’annuaire…';
    return discovery === null ? 'Annuaire momentanément indisponible. <button type="button" class="button-outline" data-directory-retry>Réessayer</button>' : 'Aucune communauté disponible pour le moment.';
  }
  function paintDiscovery() {
    const section = root.querySelector('#dcg-decouverte');
    if (section) section.innerHTML = discoveryContents();
    const search = root.querySelector('[data-portal-search-dialog][open] [data-portal-search]');
    if (search) updateSearch(search);
  }
  async function loadDiscovery() {
    if (discovery || discoveryRequest || !window.DEADELUSTV_AUTH) return;
    const request = {};
    discoveryRequest = request;
    paintDiscovery();
    try {
      const client = await window.DCGPortal.client();
      const {data, error} = await client.rpc('tcg_portal_discovery');
      if (discoveryRequest === request && !error && Array.isArray(data)) discovery = data;
    } catch {
      // Le prochain accès à la recherche ou à l’accueil peut réessayer.
    } finally {
      if (discoveryRequest === request) {
        discoveryRequest = null;
        paintDiscovery();
      }
    }
  }
  function discoveryContents() {
    const decks = discovery || [];
    if(!decks.length)return '<h2 id="dcg-discovery-title">Les DCG</h2><p role="status">'+discoveryStatus()+'</p>';
    const duration = Math.max(40, decks.length * 7);
    const group = (copy = false) => `<ul class="portal-ticker-group"${copy ? ' aria-hidden="true"' : ' aria-label="Découvrir des DCG"'}>
      ${decks.map(space => `<li><a class="portal-streamer-pill" href="${esc(space.href)}" ${copy ? 'tabindex="-1"' : `data-discovery-dcg="${esc(space.id)}"`} aria-label="Entrer dans le DCG ${esc(space.name)}"><img src="${esc(space.avatar)}" alt="" width="42" height="42" loading="lazy" referrerpolicy="no-referrer"><span>${esc(space.name)}</span></a></li>`).join('')}
    </ul>`;
    return `<div class="portal-section-top"><div><span class="overline">LES COMMUNAUTÉS</span><h2 id="dcg-discovery-title">Les DCG</h2></div></div>
      <div class="portal-ticker" style="--ticker-duration:${duration}s">${group()}${group(true)}</div>`;
  }
  const directoryActions=()=>'<div class="portal-directory-actions"><div class="portal-general-xp-bubble" data-general-xp hidden role="group" aria-label="Niveau général DCG"></div><button class="button-outline" type="button" data-portal-search-open aria-haspopup="dialog">Rechercher un streamer</button></div>';
  const returnValue=new URLSearchParams(location.search).get('dcg_return');
  let returnTarget=null;
  const codeValue=value=>window.DCGPortal.isCode(value)?value.toLowerCase():null;
  const returnLink=()=>returnTarget?'<a class="button-primary" href="'+esc(window.DCGSession.href(returnTarget.dcg,undefined,{dcgCode:returnTarget.dcgCode}))+'">Revenir au DCG →</a>':'';
  async function loadReturn(run){
    if(returnTarget||!uuid(returnValue)&&!codeValue(returnValue))return;
    try{
      const client=await window.DCGPortal.client();
      const code=codeValue(returnValue);
      if(code){
        const reply=await client.raw.rpc('tcg_dcg_invitation_by_code',{p_code:code});
        if(reply.error||!uuid(reply.data?.dcg_id))return;
        if(run!==generation||currentPage!=='accueil')return;
        returnTarget={dcg:reply.data.dcg_id,dcgCode:code};
      }else{
        const dcg=returnValue.toLowerCase(),codes=await client.routeCodes([dcg]);
        if(run!==generation||currentPage!=='accueil')return;
        const dcgCode=codes.get(dcg);
        returnTarget={dcg,dcgCode};
        if(dcgCode){
          const current=new URL(location.href);
          current.searchParams.set('dcg_return',dcgCode);
          history.replaceState(history.state,'',current.href);
        }
      }
      const host=root.querySelector('[data-portal-return]');if(host)host.innerHTML=returnLink();
    }catch{}
  }
  const isSignedIn = () => Boolean(accountUser);
  const rolesUnresolved = () => myLoading || myError;
  const hideViewerRole = () => rolesUnresolved() || isSignedIn();
  const home = () => `${returnValue?'<div data-portal-return>'+returnLink()+'</div>':''}<section class="portal-hero">
    <div>
      <span class="overline">DEADELUS CARD GAME</span>
      <h1><em>Collectionne les Communautés Twitch</em></h1>
      <p>Rejoins les constellations de tes streamers préférés et collectionne leurs cartes. Découvre des cartes exclusives au fil des événements et des nouvelles collections !</p>
    </div>
    <div class="portal-roles">
      <button class="portal-role-card portal-role-streamer" type="button" data-portal-streamer hidden>
        <svg class="portal-role-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <rect x="24" y="7" width="16" height="32" rx="8"/>
          <path d="M17 30a15 15 0 0 0 30 0M32 45v10m-9 0h18M14 15a13 13 0 0 0 0 12m36-12a13 13 0 0 1 0 12"/>
        </svg>
        <span data-portal-streamer-label>Je suis Streamer</span>
        <small data-streamer-hint hidden></small>
      </button>
      <button class="portal-role-card" type="button" data-portal-viewer hidden>
        <svg class="portal-role-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <path d="M5 32s10-16 27-16 27 16 27 16-10 16-27 16S5 32 5 32Z"/>
          <circle cx="32" cy="32" r="10"/><circle cx="32" cy="32" r="4" fill="currentColor" stroke="none"/>
        </svg>
        <span>Je suis Viewer</span>
      </button>
    </div>
    <p data-portal-streamer-status role="status" hidden></p>
    <button type="button" class="button-outline" data-streamer-discover hidden>Voir les DCG ouverts</button>
  </section>
    ${pass()}<section class="portal-directory" id="dcg-annuaire" aria-labelledby="dcg-directory-title"><div class="portal-section-top"><div><span class="overline">MES COMMUNAUTÉS</span><h2 id="dcg-directory-title">Mes DCG</h2></div>${directoryActions()}</div><div class="portal-spaces" data-portal-spaces>${directory()}</div></section>
    <section class="portal-discovery" id="dcg-decouverte" aria-labelledby="dcg-discovery-title">${discoveryContents()}</section>${searchDialog()}`;
  const rules = () => `${heading('BIEN DÉMARRER', 'Les règles du jeu')}
    <div class="portal-rules-grid">
      <button type="button" class="portal-common portal-rules-card" data-portal-login disabled
        aria-labelledby="dcg-rules-login-title dcg-rules-login-description dcg-rules-login-status">
        <svg class="portal-rule-art" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-twitch"/></svg>
        <span class="portal-rules-title" id="dcg-rules-login-title">Connexion</span>
        <span class="portal-rules-description" id="dcg-rules-login-description">Vérification de ta connexion Twitch…</span>
        <span class="portal-rules-login-status" id="dcg-rules-login-status"></span>
      </button>
      <button type="button" class="portal-common portal-rules-card" data-portal-rules-search aria-haspopup="dialog">
        <img class="portal-rule-art" src="modules/dcg/assets/rules-avatar.svg" alt="">
        <span class="portal-rules-title">Ton streamer</span>
        <span class="portal-rules-description">Recherche ton streamer préféré.</span>
      </button>
      <button type="button" class="portal-common portal-rules-card" data-portal-rules-search="carte" aria-haspopup="dialog">
        <img class="portal-rule-art portal-rule-art-print" src="modules/dcg/assets/rules-card.svg" alt="">
        <span class="portal-rules-title">Ta propre carte</span>
        <span class="portal-rules-description">Retrouve ta carte Viewer ou crée-la dans ton profil. Elle est facultative.</span>
      </button>
      <button type="button" class="portal-common portal-rules-card" data-portal-rules-search aria-haspopup="dialog">
        <img class="portal-rule-art portal-rule-art-print" src="modules/dcg/assets/rules-booster.svg" alt="">
        <span class="portal-rules-title">Commence à jouer</span>
        <span class="portal-rules-description">Choisis un DCG. Dès son lancement, ouvre tes premiers boosters.</span>
      </button>
      <button type="button" class="portal-common portal-rules-card" data-portal-rules-search aria-haspopup="dialog">
        <span class="portal-common-art" aria-hidden="true">∞</span>
        <span class="portal-rules-title">Rejoins d’autres communautés</span>
        <span class="portal-rules-description">Découvre les DCG d’autres streamers.</span>
      </button>
    </div>
    <section class="portal-faq" aria-labelledby="dcg-faq-title">
      <h2 id="dcg-faq-title">Comment ça marche ?</h2>
      <details>
        <summary>Comment jouer ?</summary>
        <p>Choisis un streamer et rejoins son DCG. Une fois le jeu lancé, ouvre tes boosters pour collectionner les cartes des Viewers, des modos et des clips, ainsi que les cartes exclusives de la communauté.</p>
        <p>La création de <button type="button" class="text-link" data-portal-rules-search="carte" aria-haspopup="dialog">ta propre carte</button> est facultative. Tu peux jouer sans carte Viewer ou la créer plus tard dans ton profil si les inscriptions sont ouvertes et que tu suis la chaîne.</p>
        <p>Tu peux échanger des cartes avec les autres joueurs de la communauté et fusionner certains exemplaires pour augmenter leur rareté.</p>
        <small>Bientôt, les collections uniques, les combats et bien d’autres nouveautés.</small>
      </details>
      <details>
        <summary>Le Connexion Pass</summary>
        <p>Le Connexion Pass est commun à tous tes DCG éligibles. Chaque journée commence à 2 h, heure de Paris.</p>
        <p>Connecte-toi chaque jour pour réserver ta récompense. Sur <a class="text-link" href="#tcg">l’accueil du portail DCG</a>, clique sur le losange du jour pour la récupérer. À la fin du cycle, tu reçois automatiquement les récompenses réservées que tu n’as pas réclamées.</p>
        <p>Tes récompenses sont doublées du jour 1 au jour 10 si tu soutiens le site à hauteur de 1 € par mois via <button type="button" class="text-link" data-paypal-support-open aria-haspopup="dialog" aria-controls="paypal-support-dialog">PayPal</button> ou si tu es abonné à la chaîne Twitch de <a class="text-link" href="https://www.twitch.tv/deadelustv" target="_blank" rel="noopener noreferrer" aria-label="DeadelusTV sur Twitch (nouvel onglet)">DeadelusTV</a>.</p>
        <p>Tu n’as pas besoin de rejoindre le DCG de DeadelusTV pour profiter du bonus dans tes autres DCG éligibles. Même si tu cumules les deux soutiens, le bonus reste limité à ×2.</p>
      </details>
      <details>
        <summary>Les boosters automatiques</summary>
        <p>Une fois le DCG lancé, ta réserve de boosters automatiques se recharge même quand tu es hors ligne, tant que tu suis la chaîne et que tu as accès au jeu.</p>
        <p>Quand la réserve est pleine, le compte à rebours s’arrête. Ouvre un booster pour libérer une place et relancer le compteur.</p>
        <p>Tu peux consulter le délai de recharge et la capacité de ta réserve dans « Mes boosters ».</p>
      </details>
      <details>
        <summary>Les boosters de présence Twitch</summary>
        <p>Si tu as rejoint le DCG, que tu suis la chaîne et que tu as accès au jeu, ta présence dans le chat Twitch te rapporte des boosters de live. Seul le temps confirmé par Twitch compte, même si tu fermes le site.</p>
        <p>Pour chaque DCG, les admins règlent le temps de présence nécessaire pour gagner un booster et le plafond de gains par joueur. Ce même plafond s’applique par jour et par live. Tes gains s’arrêtent dès que tu atteins l’une des deux limites.</p>
        <p>Le compteur du jour repart à zéro à 2 h, heure de Paris. Celui du live repart à zéro au début du live suivant.</p>
        <p>Tu peux garder autant de boosters de live que tu veux en réserve. Les ouvrir ne change pas tes compteurs.</p>
      </details>
      <details>
        <summary>Les drops manuels</summary>
        <p>Un drop manuel est une distribution de boosters déclenchée par le streamer pendant son live. Pour en profiter, tu dois avoir rejoint son DCG, avoir accès au jeu, suivre sa chaîne et être présent dans le chat.</p>
        <p>Les admins fixent dans les réglages du DCG le délai entre deux drops et un même plafond de distributions par jour et par live. Dès que l’une des deux limites est atteinte, le streamer doit attendre avant de relancer un drop.</p>
        <p>Le compteur du jour repart à zéro à 2 h, heure de Paris. Si le live continue, il garde son propre compteur. Si le streamer relance un live dans la même journée, les drops déjà distribués comptent toujours pour cette journée.</p>
        <p>Seul un abonnement Twitch à la chaîne qui distribue le drop te donne droit au multiplicateur Sub prévu par ce DCG. Le soutien via PayPal ne double pas les drops.</p>
      </details>
      <details>
        <summary>Les Alkahests</summary>
        <p>Les Alkahests sont la monnaie du jeu. Ils te permettent notamment d’acheter des boosters, de participer aux enchères et d’effectuer certaines améliorations de tes cartes dans le Laboratoire.</p>
        <p><strong>Comment en obtenir ?</strong></p>
        <ul>
          <li>En récupérant les récompenses de ton <a class="text-link" href="#tcg">Connexion Pass</a>.</li>
          <li>En dissolvant les cartes dont tu n’as plus besoin dans le Laboratoire.</li>
          <li>En vendant certaines de tes cartes à d’autres joueurs.</li>
          <li>En progressant dans ton Pass XP général.</li>
        </ul>
        <p><strong>Attention, dissoudre une carte la détruit définitivement</strong> en échange d’Alkahests. Pense à vérifier tes doubles avant de transformer ta carte préférée en poussière cosmique !</p>
        <p><strong>Chaque DCG possède son propre portefeuille d’Alkahests.</strong> Tu ne peux pas transférer les Alkahests gagnés dans une communauté vers une autre.</p>
      </details>
      <details>
        <summary>Les collections communes</summary>
        <p>En plus des collections propres à chaque streamer, tu peux découvrir des collections partagées entre plusieurs communautés. Quel que soit le DCG dans lequel tu joues, tu complètes une seule et même collection sur ton compte.</p>
        <p>Le mot « commune » signifie ici que la collection est partagée. La rareté « Commun » désigne le premier niveau de rareté d’une carte. Une carte d’une collection commune peut donc être légendaire !</p>
        <p><strong>Comment obtenir ces cartes ?</strong></p>
        <p>Dès qu’une collection est disponible, l’onglet <a class="text-link" data-common-link hidden href="#tcg/collections-communes">Collections communes</a><span data-common-placeholder>Collections communes</span> apparaît sur le portail. Choisis la collection qui t’intéresse, puis le DCG avec lequel tu souhaites payer tes boosters en Alkahests.</p>
        <p><strong>Prenons un exemple.</strong> Tu possèdes 150 Alkahests chez un streamer et 80 chez un autre. Si un booster commun coûte 100 Alkahests, tu peux l’acheter avec ton premier portefeuille. Il te restera 50 Alkahests dans le premier et 80 dans le second. Tu ne peux pas additionner tes deux soldes pour effectuer un achat.</p>
        <p>Les cartes obtenues rejoignent ta collection commune personnelle, quel que soit le portefeuille utilisé.</p>
        <p><strong>Et les échanges ?</strong></p>
        <p>Tu peux échanger tes cartes communes avec d’autres joueurs, même s’ils jouent dans des communautés différentes. Les deux cartes doivent appartenir à des collections communes et être de même rareté.</p>
        <p>Les cartes des collections communes ne peuvent pas être revendues, mises aux enchères, fusionnées ou améliorées.</p>
      </details>
      <details>
        <summary>Bonus et soutien</summary>
        <p>Tu peux soutenir le site via PayPal ou avec un abonnement à la chaîne Twitch de DeadelusTV.</p>
        <p>J’ai pris la décision de faire ce DCG lié aux communautés Twitch après qu’un de leurs représentants est devenu full payant.</p>
        <p>Cependant, prendre un serveur, une base de données, etc., ça me coûte aussi beaucoup d’argent. Il existe donc deux moyens de me soutenir afin d’être sûre que le DCG puisse durer (car nous avons plein d’idées pour le rendre encore plus attrayant).</p>
        <ul>
          <li>Un abonnement de 1 € par mois via PayPal donne droit aux avantages suivants
            <ul>
              <li>Mes remerciements pour m’aider à financer cette aventure</li>
              <li>Toutes les récompenses quotidiennes du Connexion Pass doublées du jour 1 au jour 10</li>
              <li>Un liseré doré autour de l’avatar du compte</li>
              <li>Une mise en valeur du pseudo sur la carte Viewer lorsque son identité est visible</li>
            </ul>
            <p>Tu peux masquer ces effets dans <a class="text-link" href="#tcg/mon-compte">Mon compte</a>, sous « Visibilité de mon soutien ». Tes récompenses restent les mêmes.</p>
            <p>Pour résilier ton abonnement PayPal, ouvre <strong>Mon profil</strong> dans le jeu, puis <strong>Soutenir le DCG</strong>. Si ton abonnement peut être résilié, tu y trouveras le bouton « Résilier l’abonnement ».</p>
          </li>
          <li>
            <p>Si tu es abonné à la chaîne Twitch de <a class="text-link" href="https://www.twitch.tv/deadelustv" target="_blank" rel="noopener">DeadelusTV</a>, tu bénéficies déjà de tous les avantages du soutien PayPal, ainsi que du bonus Sub sur les drops de sa chaîne, selon les réglages de son DCG.</p>
            <p>Tu peux également soutenir le projet via PayPal si tu le souhaites. Ce double soutien est toujours apprécié, mais il n’accorde aucun bonus supplémentaire.</p>
            <p>Le bonus du Connexion Pass reste plafonné à ×2 et le soutien PayPal ne double pas les drops.</p>
          </li>
        </ul>
      </details>
    </section>${searchDialog()}`;
  const profileNav = () => '<nav class="portal-profile-tabs" aria-label="Rubriques du profil"><a href="#tcg/mon-compte"'+(accountSection==='accueil'?' aria-current="page"':'')+'>Accueil</a><a href="#tcg/mon-compte/constellations"'+(accountSection!=='accueil'?' aria-current="page"':'')+'>Mes constellations</a></nav>'+(accountSection==='accueil'?'':'<nav class="portal-profile-views" aria-label="Affichage des constellations"><a href="#tcg/mon-compte/constellations"'+(accountSection==='constellations'?' aria-current="page"':'')+'>Par constellation</a><a href="#tcg/mon-compte/cartes"'+(accountSection==='cartes'?' aria-current="page"':'')+'>Toutes mes cartes</a></nav>');
  const accountTools=()=>`<section class="portal-account-tools" aria-label="Options du compte">
    <div><h2>Espace streamer</h2>
      <p data-streamer-intro>Retrouve ton DCG ou vérifie ton accès. La création s’ouvre progressivement, sur autorisation.</p>
      <p data-portal-streamer-status role="status" hidden></p>
      <div class="portal-streamer-actions">
        <a class="button-outline" data-streamer-discover href="#tcg" hidden>Voir les DCG</a>
        <button class="button-outline" type="button" data-portal-streamer>Accéder à mon espace streamer</button>
      </div>
    </div>
    <details data-support-visibility>
      <summary>Visibilité de mon soutien</summary>
      <p id="support-appearance-info">Ce choix concerne le liseré de ton avatar et la mise en valeur du pseudo de ta carte Viewer dans tes DCG. Il ne change ni ton abonnement ni tes récompenses.</p>
      <label hidden><input type="checkbox" aria-describedby="support-appearance-info" checked disabled> Autoriser les effets visuels de mon soutien</label>
      <p role="status"></p><button class="button-outline" type="button" hidden>Relire ma préférence</button>
    </details>
  </section>`;
  function mountVisibility(panel,owner){
    const checkbox=panel.querySelector('input'),status=panel.querySelector('[role="status"]'),retry=panel.querySelector('button');
    const endpoint=document.getElementById('paypal-support-dialog')?.dataset.paypalSupportEndpoint;
    const current=()=>panel.isConnected&&accountUser?.id===owner&&window.DEADELUSTV_AUTH?.userId===owner;
    let version=null,busy=false;
    async function sync(save=false){
      if(!current()||busy||save&&version===null)return;
      busy=true;checkbox.disabled=true;retry.hidden=true;
      status.textContent=save?'Enregistrement…':'Lecture de ta préférence…';
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
      try{
        if(!endpoint)throw Error('Missing endpoint');
        const client=await window.DEADELUSTV_AUTH.getClient();
        if(!current())return;
        // La lecture simple du profil ne doit pas préparer un paiement.
        const input=save?{action:'visibility',visible:checkbox.checked,version}:{action:'state',afterApproval:true};
        const {state}=await window.DEADELUSTV_PAYPAL_MONTHLY.request({client,owner,current,endpoint,controller},input);
        if(!current())return;
        const pref=state.visibility;
        if(typeof pref?.visible!=='boolean'||!Number.isSafeInteger(pref.version)||pref.version<0||
           (save&&(pref.visible!==input.visible||pref.version<=version)))throw Error('Unconfirmed preference');
        // La version zéro signifie qu’aucun choix n’est enregistré. Le jeu garde alors ses règles habituelles.
        version=pref.version;checkbox.checked=version===0||pref.visible;checkbox.disabled=false;checkbox.parentElement.hidden=false;
        status.textContent=save?'Préférence enregistrée.':'';
        if(save)void window.TCGSupport?.refresh();
      }catch{
        if(!current())return;
        version=null;checkbox.parentElement.hidden=true;retry.hidden=false;
        status.textContent=save?'Modification non confirmée. Relis ta préférence avant de réessayer.':'Préférence momentanément indisponible.';
      }finally{clearTimeout(timer);busy=false;}
    }
    panel.addEventListener('toggle',()=>{if(panel.open)void sync();});
    checkbox.addEventListener('change',()=>void sync(true));
    retry.addEventListener('click',()=>void sync());
  }
  function account() {
    const intro='<h1 class="bread portal-account-heading">ESPACE PERSONNEL</h1>';
    const navigation=profileNav();
    if(accountLoading)return intro+navigation+'<p class="portal-availability" role="status">Recherche de ta connexion Twitch…</p>';
    if(accountError)return intro+navigation+'<section class="panel portal-message"><h2>Connexion momentanément indisponible</h2><p>Réessaie pour retrouver ton compte Twitch.</p><button class="button-primary" data-portal-account-retry>Réessayer</button></section>';
    if(!accountUser)return intro+navigation+'<section class="panel portal-message"><span class="overline">TON COMPTE TWITCH</span><h2>Retrouve tes collections</h2><p>Connecte-toi pour accéder à tes cartes et à ton profil dans les DCG.</p><button class="button-primary" type="button" data-portal-login>Connexion Twitch ↗</button></section>';
    return intro+navigation+(accountSection==='accueil'?'<section class="portal-profile-xp" aria-label="Niveau général et progression"><div class="portal-profile-xp-medal" data-general-xp hidden></div><div class="portal-profile-xp-details" data-general-xp-details></div></section>':'<section id="dcg-profile-root" aria-label="Mes constellations"></section>'+searchDialog());
  }
  const statNumber = new Intl.NumberFormat('fr-FR');
  const isCount = value => Number.isSafeInteger(value) && value >= 0;
  const formatCount = value => isCount(value) ? statNumber.format(value) : '—';
  // Le Pass et les statistiques peuvent arriver dans n'importe quel ordre.
  const profileStreaks = new WeakMap();
  function syncProfileStreak(host, owner, streak) {
    if (!host.isConnected) return;
    const value = owner && owner === accountUser?.id ? streak : null;
    profileStreaks.set(host,value);
    const card = host.querySelector('[data-portal-streak]');
    if (!card) return;
    const current = card.querySelector('strong'), record = card.querySelector('p');
    const count = formatCount(value?.current), best = 'Record : '+formatCount(value?.best);
    if (current.textContent !== count) current.textContent = count;
    if (record.textContent !== best) record.textContent = best;
  }
  function profileStatCards(stats) {
    const fields = ['boosters_opened','alkahests_earned','boosters_purchased','booster_hits','legendary_cards'];
    if (!fields.every(key => isCount(stats?.[key]))) throw new Error('Invalid profile statistics');
    const card = (title,value,icon,label,detail,variant) => `<article class="portal-stat-card"${variant==='streak'?' data-portal-streak':''}>
      <span class="portal-stat-art${variant==='shine'?' portal-stat-art-shine':''}" aria-hidden="true"><img src="modules/dcg/assets/${icon}" alt=""></span>
      <h2>${title}</h2><strong class="portal-stat-value">${formatCount(value)}</strong><p>${label} : ${formatCount(detail)}</p>
    </article>`;
    return '<div class="portal-stat-grid">'+
      card('Nombre de boosters ouverts',stats.boosters_opened,'rules-booster.svg','Nombre de Hits',stats.booster_hits)+
      card('Nombre d’Alkahests récoltés',stats.alkahests_earned,'xp/dcg-alkahest-256.webp','Alkahests obtenus par dissolution',stats.dissolved_alkahests)+
      card('Nombre de boosters achetés',stats.boosters_purchased,'rules-booster.svg','Nombre de cartes différentes',stats.distinct_cards,'shine')+
      card('Nombre de cartes légendaires',stats.legendary_cards,'rules-card.svg','Nombre d’Exclusives',stats.exclusive_cards,'shine')+
      card('Jours de connexion consécutifs',null,'stats-streak.svg','Record',null,'streak')+'</div>';
  }
  async function loadProfileStats() {
    if (currentPage !== 'mon-compte' || accountSection !== 'accueil' || !accountUser) return;
    const host = root.querySelector('[data-portal-stats]');
    if (!host) return;
    const run = generation, request = ++latestStatsRequest, userId = accountUser.id;
    const current = () => run === generation && request === latestStatsRequest && accountUser?.id === userId && host.isConnected;
    host.setAttribute('aria-busy','true');
    try {
      const client = await window.DCGPortal.client();
      if (!current()) return;
      const {data,error} = await client.rpc('tcg_my_portal_stats');
      if (!current()) return;
      if (error) throw error;
      host.innerHTML = profileStatCards(data);
      syncProfileStreak(host,userId,profileStreaks.get(host));
    } catch {
      if (current()) host.innerHTML = '<p role="status">Tes statistiques sont momentanément indisponibles.</p><button class="button-outline" type="button" data-portal-stats-retry>Réessayer</button>';
    } finally {
      if (current()) host.setAttribute('aria-busy','false');
    }
  }
  const common=()=>'<section data-common-root></section>';
  function routeInvitation(parts){
    const [,first,second,third]=parts;
    // Le choix de la carte survit au retour Twitch. Il ne vaut jamais adhésion.
    if(first==='chaine'&&/^[0-9]{1,32}$/.test(second)&&(parts.length===3||parts.length===4&&third==='carte')){
      return {channel:second,forCard:third==='carte'};
    }
    if(codeValue(first)&&(parts.length===2||parts.length===3&&second==='carte')){
      return {code:codeValue(first),forCard:second==='carte'};
    }
    if(parts.length===3&&uuid(first)&&uuid(second))return {dcg:first.toLowerCase(),token:second.toLowerCase()};
    return null;
  }
  function routeDestination(parts){
    const [,value,route,...pairs]=parts,code=codeValue(value);
    if((!code&&!uuid(value))||!window.DCGSession.canOpenRoute?.(route)||route==='rejoindre'||pairs.length%2)return null;
    const params=new URLSearchParams();
    for(let i=0;i<pairs.length;i+=2){
      const key=pairs[i];
      if(params.has(key))return null;
      let filter=pairs[i+1];
      // Décoder uniquement le segment du nom, après découpage du chemin.
      if((route==='constellation'||route==='catalogue')&&key==='collection'&&!uuid(filter)){
        try{filter=decodeURIComponent(filter);}catch{return null;}
        if(uuid(filter))return null;
      }
      params.set(key,filter);
    }
    const filters=window.DCGSession.routeFilters(route,params);
    return filters.size===params.size?{code,dcg:code?null:value.toLowerCase(),route,options:Object.fromEntries(filters)}:null;
  }
  const openingPage=()=>currentPage==='rejoindre'||currentPage==='ouvrir';
  const viewerRules=
    '<h2>Règlement Viewer</h2><div class="portal-viewer-rule-text"><ul>'+
    "<li><strong>Respecte les autres.</strong> Les insultes, les menaces, le harcèlement et les propos discriminatoires sont interdits.</li>"+
    "<li><strong>Garde les échanges amicaux.</strong> Chacun collectionne à son rythme. Si quelqu’un refuse un échange, accepte sa réponse sans insister.</li>"+
    "<li><strong>Joue honnêtement.</strong> Les arnaques, la triche et l’exploitation volontaire de bugs sont interdites.</li>"+
    "<li><strong>Respecte la vie privée.</strong> Demande l’accord de la personne avant de partager un message privé, une photo ou des informations qui la concernent.</li>"+
    "<li><strong>En cas de problème, contacte la modération.</strong> Si tu subis ou observes un comportement déplacé, signale-le en privé à l’équipe via le formulaire de contact.</li>"+
    '</ul></div>';
  function invitationPage(){
    const view=invitation;
    const resume=currentPage==='ouvrir';
    const owner=Boolean(view?.userId&&view.ownerSpace);
    const tag=resume||owner?'ACCÈS AU DCG':'INVITATION VIEWER',verb=resume||owner?'Ouvrir':'Rejoindre';
    if(view?.loading)return heading(tag,verb+' un DCG')+'<p role="status">'+(resume?'Vérification du lien…':'Vérification de l’invitation…')+'</p>';
    if(view?.unverified)return heading(tag,verb+' un DCG')+'<p role="status">Vérification du compte momentanément indisponible.</p><button type="button" class="button-primary" data-portal-verify>Réessayer</button>';
    if(resume&&view?.loginRequired)return heading(tag,'Ouvrir un DCG')+'<button type="button" class="button-primary" data-portal-login>Connexion à Twitch</button>';
    if(!view?.data)return heading(tag,resume?'Lien indisponible':'Invitation indisponible')+'<p>'+(resume?'Ce lien ne correspond à aucun DCG disponible.':'Ce lien ne donne accès à aucune inscription.')+'</p><a class="button-outline" href="#tcg">Retour au portail</a>';
    const h=heading(tag,verb+' '+esc(view.data.display_name));
    if(!resume&&!owner&&!view.member&&!view.data.registration_open)return h+'<p>Les inscriptions de ce DCG sont fermées.</p><button class="button-outline" type="button" data-portal-search-open aria-haspopup="dialog">Rechercher un autre streamer</button>'+searchDialog();
    let action;
    if(!view.userId){
      action=(resume?'':'<p>Connecte-toi pour lire le règlement et rejoindre ce DCG.</p>')+
        '<button type="button" class="button-primary portal-invitation-action" data-portal-login>Connexion à Twitch</button>';
    }else if(owner||resume||view.member||view.joined){
      const label=owner?'Ouvrir mon DCG':resume?'Continuer vers le DCG':'Ouvrir mon profil';
      const notice=!resume&&!owner&&view.member?.launched===false
        ? '<p>Ce DCG est en préparation. Tu peux déjà ouvrir ton profil. Les boosters seront disponibles au lancement.</p>'
        : '';
      action=notice+'<button type="button" class="button-primary'+(owner?' portal-invitation-action':'')+'" data-portal-invitation-continue'+(view.opening?' disabled':'')+'>'+label+'</button>';
    }else{
      action=viewerRules+'<button type="button" class="button-primary portal-invitation-action" data-portal-invitation-continue'+(view.opening?' disabled':'')+'>Accepter</button>';
    }
    return h+'<section class="panel portal-message">'+action+
      (view.error?'<p role="alert">'+esc(view.error)+'</p>':'')+'</section>';
  }
  async function loadInvitation(run,view){
    try{
      const portal=await window.DCGPortal.client(),client=portal.raw;
      const entry=view.entry;
      const legacy=entry.route&&entry.dcg;
      const reply=legacy?null:entry.code?await client.rpc('tcg_dcg_invitation_by_code',{p_code:entry.code}):entry.token
        ?await client.rpc('tcg_dcg_invitation',{p_dcg_id:entry.dcg,p_invitation:entry.token}):await client.rpc('tcg_portal_directory');
      if(reply?.error)throw reply.error;
      let data=reply?.data;
      if(entry.channel){
        const matches=Array.isArray(data)?data.filter(item=>item?.broadcaster_id===entry.channel):[];
        data=matches.length===1?matches[0]:null;
      }
      if(!legacy&&(!uuid(data?.dcg_id)||typeof data.display_name!=='string'||typeof data.registration_open!=='boolean'||entry.dcg&&data.dcg_id!==entry.dcg))throw Error('Invitation invalide');
      const session=await client.auth.getSession().catch(error=>({error}));
      const sessionUserId=session?.data?.session?.user?.id;
      const verified=uuid(sessionUserId)&&!session.error?await client.auth.getUser().catch(error=>({error})):null;
      const failure=session?.error||verified?.error;
      if(failure&&failure.name!=='AuthSessionMissingError'&&(!failure.status||failure.status>=500||[408,429].includes(failure.status))){
        view.unverified=true;
        throw Error('Vérification indisponible');
      }
      const userId=verified&&!verified.error&&verified.data?.user?.id===sessionUserId?sessionUserId:null;
      if(run!==generation||!openingPage())return;
      // Appartenance vérifiée pour cet utilisateur, jamais déduite du lien.
      const member=userId?await portal.membership(legacy||data.dcg_id,userId):null;
      // Une reprise privée exige une adhésion, même avec un code court public.
      if(entry.route&&!member&&(userId||legacy)){
        view.loginRequired=!userId;
        throw Error('Communauté indisponible');
      }
      if(legacy)data=member;
      const ownerSpace=!entry.route&&member?.owner===true?member:null;
      const dcgCode=entry.code||(data.registration_open||member?.launched
        ?(await portal.routeCodes([data.dcg_id])).get(data.dcg_id)
        :undefined);
      if(run!==generation||!openingPage())return;
      view.data=data;
      view.dcgCode=dcgCode;
      view.userId=userId;
      view.ownerSpace=ownerSpace;
      view.member=member;
      if(sessionUserId&&!view.userId)view.error='Reconnecte-toi avec Twitch pour continuer.';
    }catch{
      if(run!==generation||!openingPage())return;
      view.data=null;
    }
    view.loading=false;
    // Un lien qui peut consommer un booster commun garde son clic explicite.
    const consumes=view.entry.route==='communes'&&view.entry.options?.booster;
    if(view.member&&!consumes&&(view.entry.route||view.member.launched===true)){
      await openInvitation(true);
    }
    if(run!==generation||invitation!==view)return;
    if(location.hash==='#tcg/jeu'||location.hash==='#tcg'){cancel();return;}
    document.documentElement.removeAttribute('data-dcg-opening');
    paint();
  }
  function reloadInvitation(){
    if(!invitation?.entry)return;
    const view=invitation={entry:invitation.entry,loading:true};
    paint();void loadInvitation(++generation,view);
  }
  async function openInvitation(automatic=false){
    const view=invitation;
    if(!openingPage()||!view?.data||!view.userId||view.opening||!view.member&&!view.entry.route&&!view.data.registration_open)return;
    const viewerId=view.userId;
    const current=()=>invitation===view&&view.userId===viewerId;
    view.opening=true;view.error='';if(!automatic)paint();
    try{
      const {dcgCode,entry}=view;
      if(view.ownerSpace&&view.ownerSpace.launched!==true){
        await window.DCGSession.openGame(null,'streamer',{commencer:'1',expectedViewerId:viewerId});
      }else if(entry.route||view.member){
        const route=entry.route||(entry.forCard||!view.member.launched?'profil':'boosters');
        await window.DCGSession.openGame(view.data.dcg_id,route,{
          ...entry.options,dcgCode,expectedViewerId:viewerId,replaceEntry:automatic,
          direct:view.member?.launched===true&&route==='boosters'
        });
      }else{
        const beforeOpen=view.joined?undefined:async()=>{
          const portal=await window.DCGPortal.client();
          await portal.joinInvitation(view.data.dcg_id,{...entry,code:dcgCode},viewerId,current);
          if(!current())throw Error('L’invitation a changé. Réessaie.');
          view.joined=true;
        };
        await window.DCGSession.openGame(view.data.dcg_id,'profil',{dcgCode,carte:'viewer',expectedViewerId:viewerId},beforeOpen);
      }
    }catch(error){
      if(!current())return;
      const detail=error.message||'';
      if(error.code==='viewer_session_unverified'||/^(Connexion requise|Compte ou session modifiés)$/.test(detail)){
        view.userId=null;
      }
      if(!view.ownerSpace&&!view.entry.route&&!view.joined&&view.userId){
        if(/Compte de recette Viewer non admis/i.test(detail)){
          view.error='Ce compte Twitch n’est pas autorisé pour le test Viewer. Demande l’accès à l’équipe.';
        }else{
          view.error=detail||'Impossible de rejoindre ce DCG.';
        }
      }else view.error=detail||'Impossible d’ouvrir le DCG.';
    }
    finally{if(openingPage()&&invitation===view){view.opening=false;if(!automatic)paint();}}
  }
  const renderers = {accueil:home, regles:rules, 'mon-compte':account, 'collections-communes':common, rejoindre:invitationPage, ouvrir:invitationPage};
  const nav = () => '<nav class="dcg-portal-nav" aria-label="Navigation du portail DCG">'+pages.map(page=>'<a href="'+(page==='accueil'?'#tcg':'#tcg/'+page)+'"'+(page==='collections-communes'?' data-common-link hidden':'')+(page===currentPage?' aria-current="page"':'')+'>'+titles[page]+'</a>').join('')+'</nav>';
  function mountGeneralXP(){
    const home=currentPage==='accueil';
    const profile=currentPage==='mon-compte'&&accountSection==='accueil';
    const host=home||profile?root.querySelector('[data-general-xp]'):null;
    const detailsHost=profile?root.querySelector('[data-general-xp-details]'):null;
    const id=home&&myLoading?null:accountUser?.id||null;
    const guest=home&&!myLoading&&!accountUser;
    const hidden=!id&&!guest;
    if(host===xpHost&&id===xpUser&&(!host||host.hidden===hidden))return;
    xpWidget?.destroy();xpWidget=null;xpHost=host;xpUser=id;
    if(!host)return;
    host.hidden=hidden;
    if(guest){
      host.innerHTML=window.DCGXP.markup({total:0,level:0},{label:'Niveau général',scope:'general',compact:true,showHint:true});
      return;
    }
    host.replaceChildren();
    if(!id)return;
    const current=()=>host.isConnected&&xpHost===host&&xpUser===id&&accountUser?.id===id;
    const initialXP=home&&!myError?{owner:id,dcg:mySpaces[0]?.id}:null;
    void window.DCGPortal.client({initialXP}).then(client=>{
      if(!current()||!window.DCGXPPass)return;
      xpWidget=window.DCGXPPass.mount(host,{client,userId:id,scope:'general',compact:true,detailsHost,showReadRetry:profile,rewardPresentation:profile?'popup':'flight',rewardTargets:(receipt,kind)=>profile?[]:stockWidget?.targets(receipt,kind)||[],onConfirmed:()=>{if(profile)void loadProfileStats();else void stockWidget?.refresh();},isCurrent:current});
    }).catch(()=>{if(current())host.textContent='Ta progression est momentanément indisponible.';});
  }
  function syncStocks(client){
    const host=currentPage==='accueil'&&accountUser&&mySpaces.length?root.querySelector('[data-portal-spaces]'):null;
    if(!host){clearStocks();return;}
    const key=JSON.stringify(mySpaces.map(space=>[space.id,space.broadcasterId,space.launched]).sort());
    if(stockHost===host&&stockUser===accountUser.id&&stockKey===key){stockWidget?.sync();return;}
    clearStocks();if(!window.DCGPortalStock)return;
    const id=accountUser.id;stockHost=host;stockUser=id;stockKey=key;
    stockWidget=window.DCGPortalStock.mount(host,{userId:id,isCurrent:()=>accountUser?.id===id&&currentPage==='accueil'&&stockHost===host,readers:mySpaces.filter(space=>space.launched).map(space=>({spaceId:space.id,broadcasterId:space.broadcasterId,read:()=>client.scoped(space.id,'tcg_my_boosters',{p_offset:0})}))});
  }
  function syncLive(){
    const host=currentPage==='accueil'&&accountUser&&!myLoading&&!myError&&mySpaces.length?root.querySelector('[data-portal-spaces]'):null;
    if(!host||!window.DCGPortalLive){clearLive();return;}
    const id=accountUser.id,key=JSON.stringify(mySpaces.map(space=>[space.id,space.broadcasterId]).sort());
    if(liveHost===host&&liveUser===id&&liveKey===key){liveWidget?.sync();return;}
    clearLive();liveHost=host;liveUser=id;liveKey=key;
    liveWidget=window.DCGPortalLive.mount(host,{userId:id,spaces:mySpaces,read:async space=>(await window.DCGPortal.client()).portal('live',{dcg_id:space.id}),isCurrent:()=>currentPage==='accueil'&&accountUser?.id===id&&liveHost===host&&!myLoading&&!myError});
  }
  function paint(){
    window.DCGCommon?.unmount();
    clearLive();
    clearStocks();
    clearPassGain();
    window.DCGDailyPass?.unmount();
    const profileHome=currentPage==='mon-compte'&&accountSection==='accueil';
    const stats=profileHome&&accountUser?'<section data-portal-stats aria-label="Statistiques du compte" aria-live="polite" aria-busy="true"><p>Chargement de tes statistiques…</p></section>':'';
    // La réponse peut arriver après une tabulation. Garder le lien choisi dans la même barre.
    const active=root.ownerDocument.activeElement;
    const restoreHeadingFocus=(currentPage==='mon-compte'||openingPage())&&active===root.querySelector('h1');
    const activeNav=root.contains(active)&&active.matches('nav a')?active.closest('nav').className:null;
    root.innerHTML=nav()+'<div class="dcg-portal-view">'+(renderers[currentPage]||home)()+(profileHome?pass()+stats:'')+'</div>';
    if(profileHome&&accountUser){
      root.querySelector('.dcg-portal-view').insertAdjacentHTML('beforeend',accountTools());
      mountVisibility(root.querySelector('[data-support-visibility]'),accountUser.id);
    }
    let linksReady;
    if(currentPage==='collections-communes')window.DCGCommon?.mount(root.querySelector('[data-common-root]'));
    // Une invitation ou une reprise directe ne doit déclencher aucune lecture de catalogue.
    else if(!invitation)linksReady=window.DCGCommon?.updateLinks(root);
    mountGeneralXP();
    const title=root.querySelector('h1');if(title){title.id='tcg-title';title.tabIndex=-1;if(restoreHeadingFocus)title.focus({preventScroll:true});}
    if(activeNav){
      const link=[...root.querySelectorAll('nav a')].find(a=>a.closest('nav').className===activeNav&&a.hash===active.hash);
      if(link&&!link.hidden)link.focus({preventScroll:true});
      else if(link)linksReady?.then(()=>{
        const doc=link.ownerDocument;
        if(link.isConnected&&!link.hidden&&doc.activeElement===doc.body)link.focus({preventScroll:true});
      });
    }
    if(currentPage==='mon-compte'&&accountSection!=='accueil'&&accountUser)window.DCGProfile?.mount(root.querySelector('#dcg-profile-root'),{user:accountUser,view:accountSection});
    if(currentPage==='accueil'||profileHome){
      const options={view:profileHome?'details':'progress'};
      const host=root.querySelector('[data-portal-stats]');
      if(host)options.onStreak=(owner,streak)=>syncProfileStreak(host,owner,streak);
      window.DCGDailyPass?.mount(root.querySelector('#daily-pass-root'),options);
    }
    if(stats)void loadProfileStats();
  }
  async function readAccount(run){
    try{
      if(!window.DEADELUSTV_AUTH)throw new Error('Auth unavailable');
      const client=await window.DCGPortal.client();
      const result=await client.auth.getUser();
      if(run!==generation||currentPage!=='mon-compte')return;
      if(result.error&&result.error.name!=='AuthSessionMissingError')throw result.error;
      accountUser=result.error?null:result.data?.user||null;
      accountLoading=false;accountError=false;paint();
    }catch{
      if(run!==generation||currentPage!=='mon-compte')return;
      accountUser=null;accountLoading=false;accountError=true;paint();
    }
  }
  function paintRulesLogin(connected) {
    const status = root.querySelector('#dcg-rules-login-status');
    if (!status) return;
    status.closest('button').disabled = false;
    root.querySelector('#dcg-rules-login-description').textContent = window.DEADELUSTV_AUTH?.verificationPending
      ? 'Réessaie de vérifier ta connexion Twitch.' : connected
      ? 'Retrouve tes communautés dans Mes DCG.'
      : 'Connecte-toi avec ton compte Twitch.';
    status.toggleAttribute('data-connected', connected);
    status.textContent = window.DEADELUSTV_AUTH?.verificationPending ? 'Vérification en attente' : connected ? 'Connecté' : 'Non connecté';
  }
  async function readRulesLogin(run) {
    const auth = window.DEADELUSTV_AUTH;
    if (!auth?.userId && hasSessionHint()) {
      // Réutiliser la vérification du portail pour éviter un statut rouge au chargement.
      try { await auth?.refresh?.(); } catch {}
    }
    if (run === generation && currentPage === 'regles') {
      paintRulesLogin(Boolean(auth?.userId && !auth.signingOut));
    }
  }
  function hasSessionHint(){
    if(window.DEADELUSTV_AUTH?.signingOut)return false;
    if(signedInHint||window.DEADELUSTV_AUTH?.userId||new URLSearchParams(location.search).has('code'))return true;
    try{return localStorage.getItem(config.authStorageKey)!==null;}catch{return false;}
  }
  function paintMySpaces(){if(currentPage!=='accueil')return;
    paintRoles();
    if(!accountUser||!mySpaces.length)clearStocks();
    mountGeneralXP();
    const list=root.querySelector('[data-portal-spaces]'),html=directory();
    if(list&&directoryStates.get(list)!==html){
      // La progression arrive après le premier affichage des communautés.
      const active=list.ownerDocument.activeElement;
      const current=list.contains(active)?active.dataset.dcg:null;
      list.innerHTML=html;directoryStates.set(list,html);
      if(current){
        const link=[...list.querySelectorAll('[data-dcg]')].find(a=>a.dataset.dcg===current);
        (link||root.querySelector('[data-portal-search-open]'))?.focus({preventScroll:true});
      }
    }
    stockWidget?.sync();syncLive();
  }
  async function readSpaceXP(client,run,userId){
    await Promise.allSettled(mySpaces.map(async space=>{try{
      const r=await client.scoped(space.id,'tcg_my_xp');
      if(run!==generation||accountUser?.id!==userId)return;
      if(r.error||r.data?.broadcaster_id!==space.broadcasterId)throw Error('XP indisponible');
      space.xpMarkup=window.DCGXP.markup(r.data,{scope:'streamer',compact:true,interactive:false,label:'Ton niveau chez '+space.name});
    }catch{space.xpUnavailable=true;}}));
    if(run===generation&&accountUser?.id===userId)paintMySpaces();
  }
  const viewerReturnKey='dcg-viewer-directory-until';
  let viewerUntil=0;
  try{viewerUntil=Number(sessionStorage.getItem(viewerReturnKey));}catch{}
  const streamerReturnKey='dcg-streamer-entry-until';
  let streamerUntil=0,streamerOpening=false,streamerError='',streamerBlocked=false;
  try{streamerUntil=Number(sessionStorage.getItem(streamerReturnKey));}catch{}
  function rememberStreamer(until){
    streamerUntil=until;
    try{
      if(until)sessionStorage.setItem(streamerReturnKey,String(until));
      else sessionStorage.removeItem(streamerReturnKey);
    }catch{}
  }
  function launchedStreamerSpace(){
    const owned=mySpaces.filter(space=>space.owner===true&&space.launched===true);
    return owned.length===1?owned[0]:null;
  }
  function paintRoles(){
    let node=root.querySelector('[data-portal-streamer]');
    const status=root.querySelector('[data-portal-streamer-status]');
    if(!node||!status)return;
    const discover=root.querySelector('[data-streamer-discover]');
    if(discover)discover.hidden=!streamerError||!isSignedIn();
    if(currentPage==='mon-compte'){
      root.querySelector('[data-streamer-intro]').hidden=!!streamerError;
      node.disabled=streamerOpening;
      node.textContent=streamerOpening?'Vérification en cours…':streamerError?'Vérifier mon accès':'Accéder à mon espace streamer';
      status.hidden=!streamerError;status.textContent=streamerError;
      return;
    }
    const space=launchedStreamerSpace();
    if(Boolean(space)!==node.matches('a')){
      const next=document.createElement(space?'a':'button');
      next.className=node.className;
      next.setAttribute('data-portal-streamer','');
      next.append(...node.childNodes);
      node.replaceWith(next);node=next;
    }
    if(space)node.href=space.href;
    else{node.type='button';node.disabled=streamerOpening;}
    const label=node.querySelector('[data-portal-streamer-label]');
    if(space)label.textContent='Mon DCG';
    else label.textContent=streamerBlocked?'Vérifier mon accès':streamerUntil>Date.now()&&isSignedIn()?'Continuer en Streamer':'Je suis Streamer';
    const preparing=mySpaces.some(s=>s.owner===true&&s.launched===false);
    if(preparing&&!space)label.textContent='Reprendre la préparation';
    const hint=node.querySelector('[data-streamer-hint]');
    hint.hidden=!!space||preparing||isSignedIn();
    hint.textContent=hint.hidden?'':'Création sur autorisation';
    node.hidden=rolesUnresolved()||(isSignedIn()&&!space&&!preparing&&streamerUntil<=Date.now());
    node.parentElement.hidden=node.hidden;
    root.querySelector('[data-portal-viewer]').hidden=hideViewerRole();
    status.hidden=!streamerError;status.textContent=streamerError;
  }
  async function enterStreamer(){
    if(streamerOpening||rolesUnresolved())return;
    const run=generation,actor=accountUser?.id;
    const current=()=>run===generation&&accountUser?.id===actor;
    streamerOpening=true;streamerError='';streamerBlocked=false;paintRoles();
    try{
      if(isSignedIn()){
        const dcg=launchedStreamerSpace();
        if(dcg)await window.DCGSession.openGame(dcg.id,'boosters',{dcgCode:dcg.dcgCode,expectedViewerId:accountUser.id,direct:true});
        else{
          if(!mySpaces.some(s=>s.owner===true)){
            const client=await window.DCGPortal.client();
            if(!current())return;
            const access=await client.streamerAccess(actor);
            if(!current())return;
            if(access==='not_admitted'||access==='paused'){
              streamerBlocked=true;
              streamerError=access==='paused'
                ?'Ton compte est autorisé, mais les nouvelles créations sont en pause. Tu peux continuer à jouer comme Viewer.'
                :'Ton compte n’est pas encore autorisé à créer un DCG. Tu peux déjà rejoindre une communauté et jouer comme Viewer.';
              return;
            }
          }
          if(!current())return;
          await window.DCGSession.openGame(null,'streamer',{commencer:'1',expectedViewerId:actor});
        }
        rememberStreamer(0);
      }else if(!await window.DCGSession.openStreamerLogin()){
        rememberStreamer(Date.now()+15*60*1000);
        if(await window.DEADELUSTV_AUTH.signIn()===false)rememberStreamer(0);
      }
    }catch{if(current())streamerError='Impossible de vérifier ton accès Streamer. Réessaie dans un instant.';}
    finally{if(run===generation){streamerOpening=false;paintRoles();}}
  }
  function rememberViewer(until){
    viewerUntil=until;
    try{
      if(until)sessionStorage.setItem(viewerReturnKey,String(until));
      else sessionStorage.removeItem(viewerReturnKey);
    }catch{}
  }
  async function enterViewer(){
    if(hideViewerRole())return;
    rememberViewer(Date.now()+15*60*1000);
    if(await window.DEADELUSTV_AUTH.signIn()===false)rememberViewer(0);
  }
  function finishViewerEntry(){
    if(!viewerUntil)return;
    const active=viewerUntil>Date.now();
    rememberViewer(0);
    if(!active)return;
    const behavior=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
    root.querySelector('#dcg-annuaire .portal-section-top').scrollIntoView({block:'center',behavior});
  }
  async function readMySpaces(run){
    try{
      const client=await window.DCGPortal.client();
      const local=await client.auth.getSession();if(run!==generation||currentPage!=='accueil')return;
      if(local.error)throw local.error;
      const result=local.data?.session?await client.auth.getUser():null;
      if(run!==generation||currentPage!=='accueil')return;
      if(result?.error&&result.error.name!=='AuthSessionMissingError')throw result.error;
      const user=result?.data?.user||null;
      if(accountUser?.id!==user?.id){
        myLoading=Boolean(user);myError=false;
        mySpaces=[];accountUser=user;paintMySpaces();
      }
      const resumed=await window.DCGSession.resumeStreamerLogin(user?.id);
      if(run!==generation||currentPage!=='accueil'||resumed===true)return;
      if(resumed===false){
        rememberStreamer(Date.now()+15*60*1000);
        streamerError='Ta connexion Twitch est réussie. Clique de nouveau sur le bouton pour ouvrir ton espace.';
        paintRoles();
      }
      if(!user){signedInHint=false;myLoading=false;myError=false;paintMySpaces();return;}
      finishViewerEntry();
      // Lecture de son propre compte uniquement, y compris pour un administrateur.
      // Ne pas appeler ensure_my_viewer : ouvrir le portail ne rejoint aucun DCG.
      const memberships=await client.memberships(user.id);
      if(run!==generation||currentPage!=='accueil')return;
      accountUser=user;mySpaces=memberships;
      myLoading=false;myError=false;paintMySpaces();syncStocks(client);
      await readSpaceXP(client,run,user.id);
    }catch{if(run!==generation||currentPage!=='accueil')return;mySpaces=[];myLoading=false;myError=true;paintMySpaces();}
  }
  function render(page='accueil'){
    streamerOpening=false;streamerError='';streamerBlocked=false;
    closeSearch(false);
    if(page==='jeu'){cancel();return;}
    if(!/^(ouvrir|rejoindre)\//.test(page))document.documentElement.removeAttribute('data-dcg-opening');
    if(page==='connexion-pass')window.history.replaceState(window.history.state,'','#tcg');
    const parts=page.split('/');accountSection=parts[0]==='mon-compte'&&['constellations','cartes'].includes(parts[1])?parts[1]:'accueil';
    const run=++generation;
    if(parts[0]==='rejoindre'||parts[0]==='ouvrir'){
      currentPage=parts[0];accountUser=null;
      document.title=tabTitles[currentPage];
      const entry=currentPage==='ouvrir'?routeDestination(parts):routeInvitation(parts);
      invitation={entry,loading:Boolean(entry)};
      if(!entry)document.documentElement.removeAttribute('data-dcg-opening');
      paint();if(entry)void loadInvitation(run,invitation);
      return;
    }
    invitation=null;
    currentPage=parts[0]==='mon-compte'?'mon-compte':pages.includes(page)?page:'accueil';
    document.title=tabTitles[currentPage==='mon-compte'&&accountSection!=='accueil'?accountSection:currentPage];
    accountUser=null;accountError=false;accountLoading=currentPage==='mon-compte'&&!window.DEADELUSTV_AUTH?.signingOut;mySpaces=[];myError=false;myLoading=currentPage==='accueil'&&hasSessionHint();paint();
    if(currentPage==='accueil'){
      const current=new URL(location.href);
      if(current.searchParams.get('streamer_entry')==='1'){
        rememberStreamer(Date.now()+15*60*1000);
        current.searchParams.delete('streamer_entry');
        history.replaceState(history.state,'',current.href);
      }
      paintRoles();void loadDiscovery();void loadReturn(run);
    }
    if(accountLoading)void readAccount(run);
    if(currentPage==='regles')void readRulesLogin(run);
    if(myLoading)void readMySpaces(run);
  }
  function cancel(){if(location.hash!=='#tcg/jeu')document.documentElement.removeAttribute('data-dcg-opening');window.DCGCommon?.unmount();clearLive();clearStocks();clearPassGain();window.DCGProfile?.unmount();window.DCGDailyPass?.unmount();xpWidget?.destroy();xpWidget=null;xpHost=null;xpUser=null;closeSearch(false);generation++;currentPage=null;invitation=null;accountUser=null;mySpaces=[];myLoading=false;myError=false;accountLoading=false;accountError=false;root.replaceChildren();}
  function updateSearch(field){
    const dialog=field.closest('[data-portal-search-dialog]');
    const forCard=searchStates.get(dialog)?.forCard;
    dialog.querySelector('[data-portal-search-results]').innerHTML=searchResults(field.value,forCard);
  }
  root.addEventListener('input',event=>{if(event.target.matches('[data-portal-search]'))updateSearch(event.target);});
  root.addEventListener('submit',event=>{if(event.target.matches('[data-portal-search-form]')){event.preventDefault();updateSearch(event.target.querySelector('input'));}});
  // Le médaillon informatif et le bouton de récupération ne sont jamais actifs en même temps.
  function hideXPInfo(){
    const info=root.querySelector('[data-xp-info][aria-expanded="true"]');
    if(!info)return;
    info.setAttribute('aria-expanded','false');
    info.title=info.getAttribute('aria-label');
  }
  root.addEventListener('focusin',event=>{
    const link=event.target;
    if(!link.hasAttribute('data-discovery-dcg')||!link.matches(':focus-visible'))return;
    const ticker=link.closest('.portal-ticker');
    if(!ticker)return;
    // Garder le contour entier sans déplacer la page ni les autres listes.
    const style=getComputedStyle(link);
    const gap=(parseFloat(style.outlineWidth)||0)+(parseFloat(style.outlineOffset)||0);
    const bounds=ticker.getBoundingClientRect(),pill=link.getBoundingClientRect();
    const left=pill.left-gap-bounds.left,right=pill.right+gap-bounds.right;
    if(left<0)ticker.scrollLeft+=Math.floor(left);
    else if(right>0)ticker.scrollLeft+=Math.ceil(right);
  });
  root.addEventListener('focusout',event=>{if(event.target.matches('[data-xp-info]'))hideXPInfo();});
  root.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(root.querySelector('[data-portal-search-dialog]')?.open){event.preventDefault();event.stopPropagation();closeSearch();}
    else hideXPInfo();
  });
  root.addEventListener('close',event=>{if(!event.target.matches('[data-portal-search-dialog]'))return;const saved=searchStates.get(event.target);searchStates.delete(event.target);if(saved?.restore&&saved.trigger?.isConnected)saved.trigger.focus();},true);
  root.addEventListener('click',event=>{
    const info=event.target.closest('[data-xp-info]');
    if(info){
      if(info.getAttribute('aria-expanded')==='true')hideXPInfo();
      else{
        info.removeAttribute('title');
        info.setAttribute('aria-expanded','true');
        // Respecter les marges de défilement de l’en-tête et de la barre sociale.
        info.querySelector('.portal-xp-hint').scrollIntoView?.({block:'nearest',behavior:'instant'});
      }
      return;
    }
    hideXPInfo();
    if(event.target.closest('[data-daily-pass-claim-all]')&&accountUser&&currentPage==='mon-compte'&&accountSection==='accueil')passGainRequest={user:accountUser.id,bulk:true,generation,at:Date.now()};
    const passClaim=event.target.closest('[data-daily-pass-claim]');
    if(passClaim&&accountUser&&currentPage==='mon-compte'&&accountSection==='accueil'){
      const day=Number(passClaim.dataset.rewardDay||passClaim.closest('[data-day]')?.dataset.day);
      if(Number.isInteger(day)&&day>=1&&day<=10)passGainRequest={user:accountUser.id,day,visit:passClaim.dataset.visitId,generation,at:Date.now()};
    }
    const searchTrigger=event.target.closest('[data-portal-search-open], [data-portal-rules-search]');
    if(searchTrigger)openSearch(searchTrigger);
    if(event.target.closest('[data-portal-search-close]'))closeSearch();
    if(event.target.closest('[data-portal-search-result]'))closeSearch(false);
    if(event.target.matches('[data-portal-search-dialog]')){const rect=event.target.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeSearch();}
    if(event.target.closest('[data-portal-invitation-continue]'))void openInvitation();
    if(event.target.closest('[data-spaces-retry]')&&!myLoading){
      const heading=root.querySelector('#dcg-directory-title');
      heading.tabIndex=-1;heading.focus({preventScroll:true});
      myLoading=true;myError=false;paintMySpaces();void readMySpaces(++generation);
    }
    if(event.target.closest('[data-directory-retry]'))void loadDiscovery();
    if(event.target.closest('[data-portal-viewer]'))void enterViewer();
    const discover=event.target.closest('button[data-streamer-discover]');
    if(discover&&!discover.hidden)openSearch(discover);
    if(event.target.closest('[data-portal-streamer]')){
      if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();void enterStreamer();
    }
    if(event.target.closest('[data-portal-verify]'))reloadInvitation();
    const login=event.target.closest('[data-portal-login]');
    if(login&&!login.disabled){
      const auth=window.DEADELUSTV_AUTH;
      if(auth?.verificationPending)void auth.refresh();
      else if(currentPage==='regles'&&auth?.userId){
        rememberViewer(Date.now()+15*60*1000);
        location.hash='#tcg';
      }else void auth?.signIn();
    }
    if(event.target.closest('[data-portal-account-retry]'))render(accountSection==='accueil'?'mon-compte':'mon-compte/'+accountSection);
    if(event.target.closest('[data-portal-stats-retry]'))void loadProfileStats();
  });
  window.addEventListener('tcg:directory-change',()=>{
    discovery = null;
    discoveryRequest = null;
    if (currentPage === 'accueil' || root.querySelector('[data-portal-search-dialog][open]')) {
      void loadDiscovery();
    }
  });
  window.addEventListener('deadelustv:verification-pending',()=>{
    if(currentPage==='regles')paintRulesLogin(false);
  });
  window.addEventListener('deadelustv:auth-change',event=>{signedInHint=event.detail?.authenticated===true;
    if(currentPage==='regles'){
      paintRulesLogin(signedInHint);
      return;
    }
    if(openingPage()&&invitation){
      if(invitation.userId!==(signedInHint?event.detail.userId:null))reloadInvitation();
      return;
    }
    streamerOpening=false;streamerBlocked=false;streamerError='';
    accountUser=null;mySpaces=[];myError=false;if(currentPage==='mon-compte')render(accountSection==='accueil'?'mon-compte':'mon-compte/'+accountSection);else if(currentPage==='accueil'){const run=++generation;myLoading=hasSessionHint();paintMySpaces();void loadReturn(run);if(myLoading)void readMySpaces(run);}});
  window.addEventListener('tcg:daily-pass-change',event=>{
    if(event.detail?.gains?.length)void loadProfileStats();
    if(currentPage==='accueil'&&accountUser&&event.detail?.gains?.length){
      const id=accountUser.id,host=root.querySelector('#daily-pass-root');
      void stockWidget?.refresh();stopHomeDaily();
      const anchor=event.detail?.visit?.id?host?.querySelector('[data-pass-visit="'+event.detail.visit.id+'"]'):host?.querySelector('[aria-current="step"]');
      const animation=host&&window.DCGXPRewards?.start(host,{scope:'daily',anchor,resolveTargets:(receipt,kind)=>stockWidget?.targets(receipt,kind)||[],valid:()=>accountUser?.id===id&&currentPage==='accueil'&&host.isConnected});
      if(animation){stopHomeDaily=()=>animation.cancel();void animation.complete({gains:event.detail.gains}).catch(()=>{}).finally(()=>animation.cancel());}
      return;
    }
    const request=passGainRequest;passGainRequest=null;
    if(!request||request.generation!==generation||request.user!==accountUser?.id||!request.bulk&&Date.now()-request.at>15000||currentPage!=='mon-compte'||accountSection!=='accueil')return;
    if(Boolean(request.bulk)!==Boolean(event.detail?.bulk))return;
    const host=root.querySelector('#daily-pass-root'),anchor=host?.querySelector(request.bulk?'[data-daily-pass-claim-all]':request.visit?'[data-pass-visit="'+request.visit+'"]':'[data-day="'+request.day+'"]');
    if(!anchor||!window.DCGProfileRewards)return;
    stopPassGain();
    const popup=window.DCGProfileRewards.show(host,window.DCGProfileRewards.dailyItems(event.detail?.gains),{anchor,valid:()=>request.generation===generation&&request.user===accountUser?.id});
    stopPassGain=()=>popup.cancel();
  });
  window.addEventListener('focus',()=>{if(currentPage==='accueil'&&hasSessionHint())void readMySpaces(++generation);else void loadProfileStats();});
  window.DEADELUSTV_DCG=Object.freeze({render,cancel});
})();

