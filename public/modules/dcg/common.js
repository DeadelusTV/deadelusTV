/* Configured common collections. Auth, prices, ownership and receipts remain server-controlled. */
(() => {
 'use strict';
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ranks={1:'Commun',2:'Peu commun',3:'Rare',4:'Épique',5:'Légendaire',6:'Exclusive'};
 const actions={purchase:'achat',vote:'vote',propose_trade:'proposition d’échange',accept_trade:'acceptation d’échange',cancel_trade:'annulation'};
 let loadFailed=false,searchRun=0;
 let host=null,serial=0,owner=null,state=null,offers=[],spaces=[],operation=null,error='',partners=[];
 const valid=(run,id)=>host?.isConnected&&run===serial&&owner===id;
 // Seul le catalogue public est partagé. Soldes, achats et cartes restent liés au compte.
 let published=[],expires=0,catalogueRequest=null;
 async function catalogue(client){
  if(catalogueRequest)return catalogueRequest;
  // Réutiliser la lecture pour les liens seulement. L’ouverture de la boutique relit les offres.
  if(!client&&Date.now()<expires)return published;
  catalogueRequest=(async()=>{
   const source=client||await window.DCGPortal.client();
   const r=await source.raw.rpc('tcg_common_catalogue');
   if(r.error||!Array.isArray(r.data))throw r.error||Error('Catalogue invalide');
   published=r.data;
   expires=Date.now()+60000;
   return published;
  })();
  try{return await catalogueRequest;}finally{catalogueRequest=null;}
 }
 function showLinks(links,available){
  for(const node of links)node.hidden=node.hasAttribute('data-common-link')?!available:available;
 }
 async function updateLinks(root){
  const links=root.querySelectorAll('[data-common-link],[data-common-placeholder]');
  if(!links.length)return;
  try{showLinks(links,(await catalogue()).length>0);}
  catch{showLinks(links,false);}
 }
 const backUrl=id=>published.find(o=>o.id===id)?.back_url;

 const pendingKey=action=>'dcg:common-request:'+owner+':'+action;
 function pending(action){try{return JSON.parse(sessionStorage.getItem(pendingKey(action)));}catch{return null;}}
 function card(c){return '<tcg-card model-id="'+esc(c.model_id)+'" family="common" name="'+esc(c.name)+'" collection="'+esc(c.collection)+'" rarity="'+esc(ranks[c.rarity_level])+'" finish="normal" stars="'+esc(c.star_count||0)+'" first="false" stats="false" '+(/^https:\/\//.test(c.image_url||'')?'image="'+esc(c.image_url)+'"':'placeholder="viewer"')+'></tcg-card>';}
 function shop(){
  const wallets=spaces.filter(s=>s.launched);
  const reason=loadFailed?'Lecture de tes portefeuilles indisponible.':!owner?'Connecte-toi avec Twitch pour acheter un booster commun.':
   !spaces.length?'Rejoins un DCG pour accéder à sa boutique.':!wallets.length?'Tu pourras acheter des boosters communs dès le lancement de ton DCG.':'';
  return offers.map(o=>{
   const intro='<article class="portal-common"><h2>'+esc(o.name)+'</h2><p>'+o.cards_per_booster+' cartes · '+o.price+' Alkahests par booster</p>';
   if(reason)return intro+'<form data-common-purchase="'+esc(o.id)+'"><p>'+reason+'</p><button class="button-primary" disabled>Confirmer l’achat</button></form></article>';
   return intro+'<form data-common-purchase="'+esc(o.id)+'"><label>Payer avec le DCG<select name="dcg" required>'+
    wallets.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('')+
    '</select></label><p data-common-wallet role="status">Lecture du solde choisi…</p><label>Quantité<input name="quantity" type="number" min="1" max="50" value="1" required></label>'+
    '<p data-common-cost>Coût : '+o.price+' Alkahests</p><button class="button-primary" '+(!state||operation?'disabled':'')+'>Confirmer l’achat</button></form></article>';
  }).join('')||(loadFailed?'':'<p>Aucune collection commune en vente actuellement.</p>');
 }
 function tradable(){
  const reserved=new Set(state.trades.flatMap(t=>[t.mine,t.theirs]));
  return state.copies.filter(c=>!reserved.has(c.id));
 }
 function tradeForm(){
  const available=tradable();
  const help=!available.length?(state.copies.length?'Tes cartes communes sont déjà réservées pour des échanges.':'Il te faut une carte commune pour proposer un échange.'):'Saisis au moins deux caractères du pseudo Twitch de ton partenaire.';
  return '<form data-common-trade><label>Mon exemplaire<select name="mine" required '+(!available.length?'disabled':'')+'>'+
   available.map((c,i)=>'<option value="'+esc(c.id)+'">'+esc(c.display.name)+' · '+esc(ranks[c.rarity])+' · exemplaire '+(i+1)+'</option>').join('')+
   '</select></label><label>Rechercher un partenaire Twitch<input name="search" minlength="2" maxlength="80" autocomplete="off" aria-describedby="common-search-hint" data-common-partner-search '+(!available.length?'disabled':'')+'></label>'+
   '<p id="common-search-hint" role="status">'+help+'</p><button class="button-outline" type="button" data-common-find disabled>Rechercher les cartes de même rareté</button>'+
   '<label>Carte proposée par le partenaire<select name="peer" required disabled></select></label><button class="button-outline" type="submit" disabled>Proposer cet échange</button></form>';
 }
 function personal(){
  if(loadFailed)return '<button class="button-outline" type="button" data-common-retry>Réessayer</button>';
  if(!owner)return '<p>Connecte-toi avec Twitch pour retrouver tes cartes et tes portefeuilles.</p>';
  if(!spaces.length)return '<p>Rejoins un DCG et accepte le règlement en vigueur pour utiliser les collections communes.</p><a class="button-outline" href="#tcg">Retrouver les communautés →</a>';
  const boosters=state.boosters.map(b=>'<a class="button-primary" href="'+esc(window.DCGSession.href(b.wallet_dcg,'communes',{booster:b.id,dcgCode:b.dcgCode}))+'">Ouvrir mon booster commun →</a>').join('')||'<p>Aucun booster commun à ouvrir.</p>';
  const copies=state.copies.map(c=>'<article class="portal-owned-card">'+card(c.display)+'<p>'+esc(c.display.name)+'</p></article>').join('')||'<p>Aucune carte commune possédée.</p>';
  const trades=state.trades.map(t=>'<article><p>Échange de deux cartes communes à rareté égale</p>'+(t.recipient===owner?'<button class="button-primary" data-common-command="accept_trade" data-id="'+esc(t.id)+'">Accepter</button>':'')+'<button class="button-outline" data-common-command="cancel_trade" data-id="'+esc(t.id)+'">Annuler</button></article>').join('');
  const votes=state.ballots.map(b=>'<form data-common-vote="'+esc(b.id)+'"><h3>'+esc(b.title)+'</h3><p>Une voix définitive par propriétaire Streamer. Le scrutin ne publie aucune collection automatiquement.</p><label>Collection<select name="choice" required>'+b.options.map(id=>'<option value="'+esc(id)+'"'+(b.choice===id?' selected':'')+'>'+esc(b.labels?.[id]||'Collection indisponible')+'</option>').join('')+'</select></label><button class="button-outline" '+(!state.can_vote||b.choice||operation?'disabled':'')+'>'+(b.choice?'Vote enregistré':'Confirmer mon vote')+'</button></form>').join('')||'<p>Aucun vote ouvert.</p>';
  return '<section class="portal-account-section"><h2>Mes boosters communs</h2>'+boosters+'<h2>Mes cartes communes</h2><div class="portal-owned-grid">'+copies+'</div><h2>Échanges communs</h2>'+trades+tradeForm()+'<h2>Votes Streamer</h2>'+votes+'</section>';
 }
 function paint(){
  if(!host)return;
  const resumed=owner?Object.entries(actions).filter(([a])=>pending(a)).map(([a,label])=>'<button class="button-outline" data-common-resume="'+a+'">Reprendre la dernière demande : '+label+'</button>').join(''):'';
  host.innerHTML=(error?'<p role="alert">'+esc(error)+'</p>':'')+resumed+'<div class="portal-common-grid">'+shop()+'</div>'+personal();
  for(const form of host.querySelectorAll('[data-common-purchase]'))if(form.elements.dcg)void wallet(form);
 }
 async function wallet(form){
  const run=serial,id=owner,dcg=form.elements.dcg.value,node=form.querySelector('[data-common-wallet]');if(!dcg)return;
  try{const c=await window.DCGPortal.client(),r=await c.scoped(dcg,'tcg_my_dust');if(valid(run,id)&&form.isConnected&&form.elements.dcg.value===dcg)node.textContent=r.error?'Solde indisponible':r.data.balance+' Alkahests disponibles dans ce DCG.';}catch{if(node.isConnected)node.textContent='Solde indisponible';}
 }
 async function load(){
  const run=++serial;loadFailed=false;partners=[];searchRun++;try{
   const c=await window.DCGPortal.client(),u=await c.auth.getUser();if(run!==serial||!host?.isConnected)return;if(u.error&&u.error.name!=='AuthSessionMissingError')throw u.error;owner=u.data?.user?.id||null;const id=owner;
   const list=await catalogue(c);if(!valid(run,id))return;offers=list;
   const portal=host.closest('#dcg-portal-root');
   if(portal)showLinks(portal.querySelectorAll('[data-common-link]'),offers.length>0);
   state=null;spaces=[];
   if(owner){
    const results=await Promise.allSettled([c.common('state'),c.memberships()]);if(!valid(run,id))return;
    if(results[1].status!=='fulfilled')throw results[1].reason;
    spaces=results[1].value;
    if(results[0].status==='fulfilled')state=results[0].value;
    if(state&&![state.copies,state.trades,state.ballots,state.boosters].every(Array.isArray))throw Error('Collections invalides');
    if(spaces.length&&!state)throw Error('Données personnelles indisponibles');
    if(state?.boosters.length){
     const codes=new Map(spaces.map(space=>[space.id,space.dcgCode]));
     const extra=await c.routeCodes(state.boosters.filter(b=>!codes.has(b.wallet_dcg)).map(b=>b.wallet_dcg));if(!valid(run,id))return;
     state={...state,boosters:state.boosters.map(b=>({...b,dcgCode:codes.get(b.wallet_dcg)||extra.get(b.wallet_dcg)}))};
    }
   }
   paint();
  }catch{if(host?.isConnected&&run===serial){loadFailed=true;state=null;spaces=[];error='Impossible de charger les collections communes pour le moment.';paint();}}
 }
 async function mutation(action,input){
  if(operation||!owner||!Object.hasOwn(actions,action))return;const op={run:serial,id:owner};operation=op;error='';
  const key=pendingKey(action),signature=JSON.stringify(input);let saved=pending(action);
  try{
   if(saved&&saved.signature!==signature)throw Error('Une réponse précédente reste inconnue. Reprends d’abord cette demande.');
   saved=saved||{signature,request:crypto.randomUUID()};sessionStorage.setItem(key,JSON.stringify(saved));
   const c=await window.DCGPortal.client();
   await c.common(action,{...input,request_id:saved.request});
   if(!valid(op.run,op.id))return;
   sessionStorage.removeItem(key);operation=null;await load();
  }catch(e){if(valid(op.run,op.id)){
   if(['42501','22023','40001','P0001','23514','23502','22P02'].includes(e.code))sessionStorage.removeItem(key);
   error=e.message||'Opération non confirmée. Reprends cette demande pour vérifier son résultat.';if(e.code==='40001'){error='L’offre a changé. Vérifie le DCG choisi et le nouveau prix avant de confirmer.';operation=null;await load();}
  }}finally{if(operation===op)operation=null;if(host?.isConnected&&owner===op.id)paint();}
 }
 function submit(e){
  const form=e.target;if(!host?.contains(form))return;e.preventDefault();const data=new FormData(form);
  if(form.matches('[data-common-purchase]')){if(!state||!spaces.some(s=>s.launched&&s.id===data.get('dcg')))return;const o=offers.find(x=>x.id===form.dataset.commonPurchase);if(o)void mutation('purchase',{collection_id:o.id,version:o.version,confirmed_price:o.price,dcg_id:data.get('dcg'),quantity:Number(data.get('quantity'))});}
  else if(form.matches('[data-common-vote]'))void mutation('vote',{ballot_id:form.dataset.commonVote,choice:data.get('choice')});
  else if(form.matches('[data-common-trade]')){const p=partners[Number(data.get('peer'))];if(p&&!form.elements.peer.disabled&&tradable().some(c=>c.id===data.get('mine')))void mutation('propose_trade',{mine:data.get('mine'),theirs:p.copy_id,recipient:p.recipient});}
 }
 function clearPartners(form){
  searchRun++;partners=[];
  form.elements.peer.replaceChildren();form.elements.peer.disabled=true;
  form.querySelector('[type="submit"]').disabled=true;
  const ready=!!form.elements.mine.value&&form.elements.search.value.trim().length>=2;
  form.querySelector('[data-common-find]').disabled=!ready;
  form.querySelector('[role="status"]').textContent=ready?'Recherche limitée aux cartes de même rareté.':'Saisis au moins deux caractères du pseudo Twitch de ton partenaire.';
 }
 async function findPartner(form){
  const run=serial,id=owner,mine=tradable().find(c=>c.id===form.elements.mine.value),search=form.elements.search.value.trim();
  if(!mine||search.length<2)return;
  clearPartners(form);
  const request=searchRun,button=form.querySelector('[data-common-find]'),note=form.querySelector('[role="status"]');
  const current=()=>valid(run,id)&&form.isConnected&&request===searchRun;
  button.disabled=true;note.textContent='Recherche en cours…';
  try{
   const c=await window.DCGPortal.client(),r=await c.common('trade_options',{search,rarity:mine.rarity});
   if(!current())return;
   if(!Array.isArray(r.items))throw Error('Invalid trade options');
   partners=r.items;
   partners.forEach((p,i)=>form.elements.peer.add(new Option(p.display_name+' · '+p.display.name,String(i))));
   form.elements.peer.disabled=!partners.length;
   form.querySelector('[type="submit"]').disabled=!partners.length;
   note.textContent=partners.length?'Choisis une carte parmi les résultats.':'Aucune carte disponible de même rareté pour cette recherche. Vérifie le pseudo ou choisis un autre exemplaire.';
  }catch{if(current())note.textContent='Recherche indisponible. Réessaie dans un instant.';}
  finally{if(current())button.disabled=false;}
 }
 function click(e){
  const retry=e.target.closest('[data-common-retry]');
  if(retry){
   error='';
   if(document.activeElement===retry)host.parentElement.querySelector('h1')?.focus({preventScroll:true});
   retry.disabled=true;void load();
  }
  const command=e.target.closest('[data-common-command]');if(command)void mutation(command.dataset.commonCommand,{trade_id:command.dataset.id});
  const resume=e.target.closest('[data-common-resume]');if(resume){const action=resume.dataset.commonResume,p=pending(action);if(p)void mutation(action,JSON.parse(p.signature));}
  if(e.target.closest('[data-common-find]'))void findPartner(e.target.closest('form'));
 }
 function input(e){if(e.target.matches('[data-common-partner-search]'))clearPartners(e.target.form);}
 function change(e){
  const purchase=e.target.closest('[data-common-purchase]');if(purchase){if(e.target.name==='dcg')void wallet(purchase);if(e.target.name==='quantity'){const o=offers.find(x=>x.id===purchase.dataset.commonPurchase);purchase.querySelector('[data-common-cost]').textContent='Coût : '+o.price*Number(e.target.value)+' Alkahests';}}
  if(e.target.matches('[data-common-trade] select[name="mine"]'))clearPartners(e.target.form);
 }
 function unmount(){serial++;operation=null;if(host){host.removeEventListener('submit',submit);host.removeEventListener('click',click);host.removeEventListener('change',change);host.removeEventListener('input',input);}host=null;state=null;owner=null;partners=[];}
 function mount(node){
  unmount();
  if(!node)return;
  // Le titre et la cible du focus survivent à la lecture des offres et aux changements de compte.
  node.innerHTML='<header class="portal-heading"><div class="bread">DES UNIVERS À PARTAGER</div><h1>Collections communes</h1><p>Les cartes communes s’échangent à rareté égale, sans revente, enchère ni évolution.</p></header><div data-common-content></div>';
  host=node.querySelector('[data-common-content]');
  error='';host.innerHTML='<p role="status">Lecture des collections communes…</p>';
  host.addEventListener('submit',submit);host.addEventListener('click',click);
  host.addEventListener('change',change);host.addEventListener('input',input);
  void load();
 }
 window.addEventListener('deadelustv:auth-change',()=>{if(host){state=null;offers=[];spaces=[];owner=null;partners=[];operation=null;host.replaceChildren();void load();}});
 window.DCGCommon=Object.freeze({mount,unmount,updateLinks,backUrl});
})();
