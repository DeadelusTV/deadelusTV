/* Shared by the website and the DCG. Permissions and ownership are checked by RPC. */
(() => {
 'use strict';
 const host=document.currentScript?.dataset.contactHost||'tcg';
 const adminPage=document.currentScript?.dataset.contactAdminPage||'';
 let embeddedRoot=null,savedAdminState=null,lastAccessSignal='';const boundRoots=new WeakSet();
 const topics={site:[['phasmophobia','La partie Phasmophobia'],['crewmongus','La partie Crewmong Us'],['pavillon_noir','La partie Pavillon noir'],['suggestion','Suggestions'],['appeal','Contester une suspension / sanction']],tcg:[['booster','Un booster'],['catalogue','La Constellation'],['laboratory','Le Laboratoire'],['trade_market','Les échanges et/ou le Marché'],['bug','Remonter un bug'],['other','Autre'],['suggestion','Suggestions'],['appeal','Contester une suspension / sanction']]};
 const labels={new:'Nouvelle',in_progress:'En cours',resolved:'Résolue'};
 const statuses={new:'Nouvelles',in_progress:'En cours',resolved:'Résolues'};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const when=s=>s?new Date(s).toLocaleString('fr-FR'):'';
 const authorLabel=name=>/^Compte dédié · [0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(name)?'Administration':name;
 const topicLabel=(a,t)=>t==='launch_unlock'?'Demande pour débloquer mon DCG':topics[a]?.find(x=>x[0]===t)?.[1]||'Autre';
 const availableTopics=()=>[...topics[state.area],...(state.area==='tcg'&&state.requesterType==='streamer'?[['launch_unlock','Demande pour débloquer mon DCG']]:[])];
 const key=()=>crypto.randomUUID();
 const dialog=document.createElement('dialog');dialog.className='contact-dialog';dialog.setAttribute('aria-labelledby','contact-title');document.body.append(dialog);
 const account=document.getElementById('site-account');
 let inbox=null,bellRun=0,bellBusy=false,bellError='',legacyBell=false;
 const bell=host==='site'&&account?createBell():null;
 function createBell(){
  const root=document.createElement('div');
  root.id='site-notifications';
  root.hidden=true;
  root.innerHTML=`
   <button id="site-notifications-toggle" type="button" aria-label="Notifications" aria-expanded="false" aria-controls="site-notifications-panel">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
    <span data-site-count aria-hidden="true" hidden></span>
   </button>
   <section id="site-notifications-panel" aria-label="Notifications" hidden>
    <div class="notice-head"><h2>Notifications</h2><button type="button" aria-label="Fermer les notifications" data-site-close>×</button></div>
    <div data-site-items aria-live="polite"></div>
    <button type="button" data-site-refresh>Actualiser</button>
   </section>`;
  account.before(root);
  const toggle=root.querySelector('#site-notifications-toggle'),panel=root.querySelector('section');
  const badge=root.querySelector('[data-site-count]'),items=root.querySelector('[data-site-items]');
  let closeTimer;
  const isOpen=()=>toggle.getAttribute('aria-expanded')==='true';
  function close(restore=false){
   clearTimeout(closeTimer);
   if(!isOpen())return;
   toggle.setAttribute('aria-expanded','false');
   if(restore)toggle.focus();
   panel.inert=true;
   panel.classList.add('is-closing');
   const transitions=panel.getAnimations?.()||[];
   if(!transitions.length){panel.hidden=true;return;}
   Promise.allSettled(transitions.map(animation=>animation.finished)).then(()=>{
    if(!isOpen()&&!panel.getAnimations().length)panel.hidden=true;
   });
  }
  toggle.addEventListener('click',()=>{
   if(isOpen())return close();
   document.querySelector('.menu-toggle[aria-controls="main-nav"][aria-expanded="true"]')?.click();
   panel.inert=false;
   panel.classList.remove('is-closing');
   panel.hidden=false;
   toggle.setAttribute('aria-expanded','true');
  });
  // Comme pour Mon compte, le délai couvre aussi le trajet entre le bouton et le panneau.
  for(const area of [toggle,panel]){
   area.addEventListener('pointerenter',event=>{
    if(event.pointerType==='mouse')clearTimeout(closeTimer);
   });
   area.addEventListener('pointerleave',event=>{
    if(event.pointerType!=='mouse'||!isOpen())return;
    clearTimeout(closeTimer);
    closeTimer=setTimeout(()=>{
     if(!panel.querySelector(':focus-visible'))close();
    },500);
   });
  }
  root.querySelector('[data-site-close]').onclick=()=>close(true);
  root.querySelector('[data-site-refresh]').onclick=()=>{bellError='';void sync();};
  items.addEventListener('click',event=>{
   const button=event.target.closest('button');
   if(!button||button.disabled||bellBusy)return;
   if(button.dataset.page)return void loadBell('list',null,Number(button.dataset.page));
   const row=inbox?.items.find(n=>n.key===button.dataset.key);
   if(button.dataset.action){
    if(row)void loadBell(button.dataset.action,row.key);
    return;
   }
   const action=button.dataset.notice;
   if(!action)return;
   close(true);
   open(action==='mine'?'mine':'admin',{unread:action==='mine',updates:action==='updates',ticket:row?.ticket});
  });
  document.addEventListener('click',event=>{if(!event.composedPath().includes(root))close();});
  document.addEventListener('focusin',event=>{if(!root.contains(event.target))close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')close(true);});
  window.addEventListener('hashchange',()=>close());
  const count=value=>Number.isSafeInteger(value)&&value>0?value:0;
  function noticeRow(n){
   const key=esc(n.key),number=esc(n.number);
   const label=n.kind==='signal'?'Une intervention est requise.':
    n.kind==='mine'?'Réponse à ta demande n°'+number:
    n.kind==='incoming'?'Nouvelle demande n°'+number:'Réponse du joueur · Demande n°'+number;
   const title=n.kind==='signal'?'<p class="notice-required">'+label+'</p>':
    '<button type="button" data-notice="'+esc(n.kind)+'" data-key="'+key+'">'+label+'</button>';
   return '<div class="notice-row'+(n.unread?' unread':'')+'">'+title+
    '<div class="notice-actions" role="group" aria-label="'+label+'">'+
    (n.unread?'<button type="button" data-action="read" data-key="'+key+'">Marquer comme lue</button>':'')+
    '<button type="button" data-action="delete" data-key="'+key+'">Supprimer</button></div></div>';
  }
  let previous='';
  return function renderBell(){
   root.hidden=!actor;
   if(!actor){close();panel.hidden=true;bellRun++;inbox=null;bellBusy=false;bellError='';legacyBell=false;}
   const personal=count(caps?.my_unread);
   const incoming=caps?.staff?count(caps.new_count):0;
   const replies=caps?.staff?count(caps.updates_count):0;
   const aggregate=personal+incoming+replies+Number(intervention===true);
   // Éviter de faire réapparaître les alertes supprimées pendant la connexion.
   const total=inbox?count(inbox.unread):legacyBell?aggregate:0;
   badge.hidden=!total;
   badge.textContent=total>99?'99+':total?String(total):'';
   toggle.setAttribute('aria-label',total?'Notifications · '+total:'Notifications');
   const rows=[];
   if(inbox){
    rows.push(...inbox.items.map(noticeRow));
    if(inbox.page>0)rows.push('<button type="button" data-page="'+(inbox.page-1)+'">Précédentes</button>');
    if(inbox.more)rows.push('<button type="button" data-page="'+(inbox.page+1)+'">Suivantes</button>');
   }else if(legacyBell){
    // Rester utilisable pendant une mise à jour décalée de la base et du site.
    if(intervention===true)rows.push('<p class="notice-required">Une intervention est requise.</p>');
    if(personal)rows.push('<button type="button" data-notice="mine">'+personal+(personal===1?' réponse à tes demandes':' réponses à tes demandes')+'</button>');
    if(incoming)rows.push('<button type="button" data-notice="incoming">'+incoming+(incoming===1?' nouvelle demande reçue':' nouvelles demandes reçues')+'</button>');
    if(replies)rows.push('<button type="button" data-notice="updates">'+replies+(replies===1?' réponse de joueur':' réponses de joueurs')+'</button>');
   }
   if(bellError)rows.unshift('<p role="alert">'+esc(bellError)+'</p>');
   if(unavailable)rows.push('<p>Vérification incomplète. Réessaie dans un instant.</p>');
   const waiting=intervention===null||(!legacyBell&&!inbox&&aggregate>0);
   const html=!actor?'':rows.join('')||(waiting?'<p>Vérification en cours…</p>':'<p>Aucune nouvelle notification.</p>');
   if(previous!==html){previous=html;items.innerHTML=html;}
   items.querySelectorAll('button').forEach(b=>b.disabled=bellBusy);
   root.querySelector('[data-site-refresh]').disabled=bellBusy;
  };
 }
 async function loadBell(action='list',key=null,page=inbox?.page||0){
  if(!actor||!bell||bellBusy)return;
  const u=actor,e=epoch,c=client,run=++bellRun;
  const valid=()=>run===bellRun&&e===epoch&&u===actor;
  const writing=action!=='list';
  const panel=writing?document.getElementById('site-notifications-panel'):null;
  const restore=writing&&panel.contains(document.activeElement);
  const index=inbox?.items.findIndex(n=>n.key===key);
  if(writing){bellBusy=true;bellError='';bell();}
  try{
   const result=await timed(c.rpc('site_notifications',{p_actor:u,p_action:action,p_key:key,p_page:page,p_signal:intervention===true}));
   if(!valid())return;
   if(!writing&&result.error?.code==='PGRST202'){inbox=null;legacyBell=true;bellError='';return;}
   const d=result.data;
   if(result.error||!Array.isArray(d?.items)||d.actor!==u||!Number.isSafeInteger(d.page))throw Error();
   const session=await timed(c.auth.getSession());
   if(!valid())return;
   if(session.error||session.data?.session?.user?.id!==u){clearIdentity();return;}
   if(d.items.some(n=>n.kind==='signal'&&intervention!==true||n.kind!=='mine'&&!caps?.staff))throw Error();
   inbox=d;bellError='';legacyBell=false;
  }catch{
   if(valid())bellError=writing?'Action non confirmée. Actualise les notifications.':'Notifications indisponibles. Réessaie dans un instant.';
  }finally{
   if(valid()){
    bellBusy=false;bell();
    if(restore&&!panel.hidden&&!panel.inert&&document.activeElement===document.body){
     const rows=panel.querySelectorAll('.notice-row');
     (rows[Math.min(index,rows.length-1)]?.querySelector('button')||panel.querySelector('[data-site-refresh]')).focus();
    }
   }
  }
 }
 // Only a server-confirmed boolean may produce the generic notice.
 let intervention=false,unavailable=false;
 async function checkIntervention(c,n,u){
  try{
   const result=await timed(c.rpc('tcg_card_removal_admin_alert'));
   if(n!==accessRun||actor!==u||!caps?.staff)return;
   if(result.error||typeof result.data!=='boolean')throw Error();
   if(result.data){
    const session=await timed(c.auth.getSession());
    if(n!==accessRun||actor!==u||!caps?.staff)return;
    if(session.error||session.data?.session?.user?.id!==u){clearIdentity();return;}
   }
   intervention=result.data;
  }catch{
   if(n!==accessRun||actor!==u||!caps?.staff)return;
   intervention=false;
   unavailable=true;
  }
  if(!intervention&&inbox?.items.some(i=>i.kind==='signal'))inbox=null;
  bell();
  if(intervention||caps.my_unread||caps.new_count||caps.updates_count)void loadBell();
  else{inbox=null;bell();}
 }
 let actor=null,client=null,caps=null,epoch=0,accessRun=0,panelRun=0,trigger=null,identityState='checking';
 const fresh=()=>({mode:'new',requesterType:'viewer',area:host==='site'?'site':'tcg',topic:'',body:'',community:null,communityQuery:'',requestKey:null,busy:false,error:'',notice:'',list:null,detail:null,reply:'',replyKey:null,note:'',nextStatus:'new',awaiting:false,resolve:false,search:'',members:null,choices:{},unreadOnly:false,updatesOnly:false});
 let state=fresh();
 const isAdmin=(mode=state.mode)=>mode==='admin'||mode==='permissions';
 const surface=()=>embeddedRoot&&isAdmin()?embeddedRoot:dialog;
 const visible=()=>dialog.open||!!(embeddedRoot?.isConnected&&isAdmin());
 function timed(p){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('La réponse prend trop de temps. Réessaie, ton envoi ne sera pas dupliqué.')),20000);})]).finally(()=>clearTimeout(timer));}
 async function rpc(name,args){const e=epoch,u=actor,c=client;if(!u||!c)throw Error('Connexion Twitch requise.');const r=await timed(c.rpc(name,args));if(e!==epoch||u!==actor)throw Error('session_changed');if(r.error){if(r.error.code==='42501'&&isAdmin()){caps={...caps,staff:false,permissions:false};state.detail=null;state.list=null;state.members=null;paintAccess();}throw r.error;}return r.data;}
 function paintAccess(){
  document.querySelectorAll('[data-contact-admin-open]').forEach(el=>el.hidden=!caps?.staff);
  document.querySelectorAll('[data-contact-mine-open]').forEach(el=>{el.hidden=!actor;const badge=el.querySelector('[data-contact-unread]');if(badge){badge.textContent=String(caps?.my_unread||0);badge.hidden=!caps?.my_unread;}});
  if(!actor||!caps?.staff){
   intervention=false;
   if(inbox?.items.some(i=>i.kind!=='mine'))inbox=null;
  }
  if(!actor)unavailable=false;
  bell?.();
  if(!caps?.staff){savedAdminState=null;if(embeddedRoot)embeddedRoot.replaceChildren();}
  const signal=JSON.stringify({actorId:actor,...caps});if(signal!==lastAccessSignal){lastAccessSignal=signal;window.dispatchEvent(new CustomEvent('site:support-access-change',{detail:{actorId:actor,...caps}}));}
 }
 function resetPanel(){
  // Seul le choix de l’onglet survit à la vérification, jamais le contenu d’un compte.
  const mine=dialog.open&&state.mode==='mine';
  savedAdminState=null;
  if(embeddedRoot)embeddedRoot.replaceChildren();
  state=fresh();
  if(embeddedRoot&&!dialog.open)state.mode='admin';
  else if(mine)state.mode='mine';
  if(pendingRoute)queueMicrotask(resumeRoute);
 }
 function clearIdentity(status='checking'){epoch++;accessRun++;panelRun++;actor=null;client=null;caps=null;identityState=status;resetPanel();paintAccess();if(visible())paint();}
 function temporaryFailure(error){
  // Même distinction que dans site-auth.js entre session absente et vérification interrompue.
  const status=Number(error?.status);
  return error?.name!=='AuthSessionMissingError'&&error?.code!=='session_not_found'&&
   error?.code!=='refresh_token_not_found'&&(!status||status>=500||status===408||status===429);
 }
 async function retryIdentity(){
  if(identityState!=='failed')return;
  identityState='checking';paint();
  const n=accessRun;
  if(host==='site'&&window.DEADELUSTV_AUTH?.verificationPending){
   // La reprise du compte peut déjà relancer sync via auth-change.
   try{await window.DEADELUSTV_AUTH.refresh();}
   catch{if(n===accessRun)clearIdentity('failed');return;}
  }
  if(n===accessRun)await sync();
 }
 async function sync(){
  if(host==='site'&&window.DEADELUSTV_AUTH?.verificationPending){clearIdentity('failed');return;}
  const n=++accessRun,e=epoch,priorActor=actor;
  try{
   const c=host==='site'?await window.DEADELUSTV_AUTH?.getClient():window.TCGAuth?.client;
   if(n!==accessRun||e!==epoch||!dialog.isConnected)return;
   if(!c){clearIdentity('failed');return;}
   const r=await timed(c.auth.getUser()).catch(error=>({error}));
   if(n!==accessRun||e!==epoch||!dialog.isConnected)return;
   if(r.error&&temporaryFailure(r.error)){clearIdentity('failed');return;}
   const user=r.error?null:r.data?.user;
   if(actor&&actor!==user?.id){
    epoch++;panelRun++;resetPanel();
    actor=null;caps=null;paintAccess();
   }
   actor=user?.id||null;client=c;identityState='ready';
   if(!actor){caps=null;paintAccess();if(visible())paint();return;}
   const u=actor,result=await timed(c.rpc('site_support_access'));if(n!==accessRun||u!==actor||!dialog.isConnected)return;
   if(result.error||!result.data)throw result.error||Error();
   const before=caps?.staff;
   caps=result.data;
   unavailable=false;
   if(before&&!caps.staff)inbox=null;
   if(!bellBusy)bellRun++;
   if(bell&&caps?.staff===true){
    if(!before)intervention=null;
    void checkIntervention(c,n,u);
   }else if(bell&&caps?.my_unread)void loadBell();
   else inbox=null;
   paintAccess();const live=surface().querySelector('[data-contact-live]');if(live)live.hidden=!(state.mode==='admin'?caps.updates_count:caps.my_unread);
   if(visible()&&before&&!caps?.staff&&isAdmin()){panelRun++;state.detail=null;state.list=null;state.members=null;state.error='Votre accès à l’administration a été retiré.';paint();}
   else if(visible()&&priorActor!==actor){paint();if(state.mode!=='new'&&!state.busy)void loadList();}
   else if(visible()&&isAdmin()&&!before&&caps?.staff){paint();if(!state.busy&&!state.list&&!state.detail)void loadList();}
   else if(visible()&&state.mode!=='new'&&!state.busy&&!(state.mode==='permissions'?state.members:state.list||state.detail)){paint();void loadList();}
  }catch(error){if(n!==accessRun||!dialog.isConnected)return;
   intervention=false;unavailable=true;inbox=null;bell?.();
   if(!actor){identityState='failed';if(visible())paint();}
   else if(!caps)clearIdentity('failed');}
 }
 function top(){if(embeddedRoot&&isAdmin())return '<h2 id="contact-inline-title">Demandes</h2>';const admin=isAdmin();return '<div class="contact-heading"><div><span class="contact-overline">'+(admin?'ADMINISTRATION DU SITE':'CONTACT & SUIVI')+'</span><h2 id="contact-title">'+(admin?'Demandes et permissions':state.mode==='mine'?'Mes demandes':'Contacter l’équipe')+'</h2></div><button class="contact-close" type="button" data-contact-close aria-label="Fermer" '+(state.busy?'disabled':'')+'>×</button></div>'+
  '<nav class="contact-tabs" aria-label="'+(admin?'Administration du site':'Contact')+'">'+(admin?'<button data-contact-mode="admin" '+(state.mode==='admin'?'aria-current="page"':'')+'>Demandes</button>'+(caps?.permissions?'<button data-contact-mode="permissions" '+(state.mode==='permissions'?'aria-current="page"':'')+'>Permissions</button>':''):'<button data-contact-mode="new" '+(state.mode==='new'?'aria-current="page"':'')+'>Nouvelle demande</button><button data-contact-mode="mine" '+(state.mode==='mine'?'aria-current="page"':'')+'>Mes demandes</button>')+'</nav>';
 }
 function communityField(){
  if(state.area!=='tcg')return '';
  const c=state.community;
  return '<div class="contact-community"><label>Communauté concernée <small>Facultatif</small>'+
   '<input type="search" role="combobox" name="community" aria-autocomplete="list" aria-expanded="false" aria-controls="contact-communities" aria-describedby="community-feedback" maxlength="80" autocomplete="off" placeholder="Pseudo Twitch ou nom du DCG" value="'+esc(state.communityQuery)+'"></label>'+
   '<div id="contact-communities" role="listbox" aria-label="Communautés" hidden></div>'+
   '<div class="community-feedback" id="community-feedback" role="status">'+
    (c?'Communauté sélectionnée · '+esc(c.display_name):'Sélectionne une suggestion ou laisse le champ vide.')+'</div></div>';
 }
 function bindCommunity(pane){
  const input=pane.querySelector('[data-contact-form] [name=community]');
  if(!input)return;
  const list=pane.querySelector('#contact-communities'),feedback=pane.querySelector('#community-feedback');
  let timer,generation=0,index=-1,rows=[],pending=false;
  function closeList(){
   generation++;clearTimeout(timer);pending=false;index=-1;rows=[];list.hidden=true;list.replaceChildren();
   input.removeAttribute('aria-activedescendant');input.setAttribute('aria-expanded','false');
  }
  function dismiss(){
   if(pending||!list.hidden)feedback.textContent='Sélectionne une suggestion ou efface le champ.';
   closeList();
  }
  function choose(i){
   const item=rows[i];if(!item||state.busy)return;
   state.community=item;state.communityQuery=input.value='@'+item.login;state.requestKey=null;
   input.setCustomValidity('');closeList();feedback.textContent='Communauté sélectionnée · '+item.display_name;input.focus();
  }
  function search(){
   closeList();
   const term=input.value.trim().replace(/^@/,'');
   const n=generation,reader=actor,formState=state;
   const valid=()=>n===generation&&reader===actor&&formState===state&&input.isConnected&&visible()&&!state.busy;
   input.setCustomValidity(input.value.trim()?'Sélectionne une communauté proposée ou efface ce champ.':'');
   if(term.length<2){feedback.textContent=term?'Tape au moins deux caractères.':'Sélectionne une suggestion ou laisse le champ vide.';return;}
   pending=true;feedback.textContent='Recherche…';
   timer=setTimeout(async()=>{
    if(!valid())return;
    try{
     const data=await rpc('site_support_communities',{p_query:term});
     if(!valid())return;
     if(data?.actor_id!==reader||!Array.isArray(data.items)||data.items.length>8||data.items.some(c=>
       !/^[a-z0-9_]{1,25}$/.test(c?.login||'')||!c.dcg_id||typeof c.display_name!=='string'))throw Error();
     rows=data.items;
     feedback.textContent=rows.length?'Choisis la communauté concernée.':'Aucune communauté trouvée. Vérifie le pseudo ou laisse le champ vide.';
     rows.forEach((c,i)=>{
      const option=document.createElement('button');option.type='button';option.id='community-match-'+i;
      option.setAttribute('role','option');option.setAttribute('aria-selected','false');option.tabIndex=-1;
      option.textContent='@'+c.login+(c.display_name.toLowerCase()===c.login?'':' · '+c.display_name);
      option.onpointerdown=option.onmousedown=e=>e.preventDefault();
      option.onclick=()=>choose(i);list.append(option);
     });
     list.hidden=!rows.length;input.setAttribute('aria-expanded',String(!!rows.length));
    }catch{if(valid())feedback.textContent='Recherche indisponible. Réessaie ou efface le champ pour envoyer ta demande.';}
    finally{if(n===generation)pending=false;}
   },220);
  }
  input.oninput=()=>{state.community=null;state.communityQuery=input.value;state.requestKey=null;search();};
  input.onfocus=()=>{if(!state.community&&input.value.trim()&&!rows.length)search();};
  input.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==='Escape'&&(pending||!list.hidden)){e.preventDefault();dismiss();return;}
   if(e.key==='Enter'&&index>=0){e.preventDefault();choose(index);return;}
   if(!['ArrowDown','ArrowUp'].includes(e.key))return;
   e.preventDefault();if(!rows.length){if(!state.community)search();return;}
   index=e.key==='ArrowDown'?(index+1)%rows.length:index<=0?rows.length-1:index-1;
   [...list.children].forEach((el,i)=>el.setAttribute('aria-selected',String(index===i)));
   input.setAttribute('aria-activedescendant',list.children[index].id);
   list.children[index].scrollIntoView?.({block:'nearest'});
  };
  pane.querySelector('.contact-community').onfocusout=e=>{if(!e.currentTarget.contains(e.relatedTarget))dismiss();};
  if(input.value.trim()&&!state.community)input.setCustomValidity('Sélectionne une suggestion ou efface le champ.');
 }

 function form(){return '<form data-contact-form><label>Je suis<select name="requesterType"><option value="viewer" '+(state.requesterType==='viewer'?'selected':'')+'>Viewer</option><option value="streamer" '+(state.requesterType==='streamer'?'selected':'')+'>Streamer</option></select></label><label>Ta demande concerne<select name="area" required><option value="site" '+(state.area==='site'?'selected':'')+'>Le site</option><option value="tcg" '+(state.area==='tcg'?'selected':'')+'>Le DCG</option></select></label><label>Sujet<select name="topic" required><option value="">Choisir un sujet</option>'+availableTopics().map(([v,l])=>'<option value="'+v+'" '+(state.topic===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+communityField()+'<label>Ton message<textarea name="message" aria-describedby="contact-message-help" rows="7" minlength="10" maxlength="8000" required placeholder="Décris ta demande.">'+esc(state.body)+'</textarea></label><p class="contact-help" id="contact-message-help">Tu peux inclure dans ton message des liens vers des captures d’écran ou des vidéos pour nous aider à comprendre ton problème.</p><p class="contact-help">Retrouve les réponses de l’équipe dans « Mes demandes ». Pour demander le retrait de ta carte, choisis « Le DCG → Autre » et précise la carte concernée.</p><button class="contact-primary" type="submit">Envoyer ma demande</button></form>';}
 function list(){
  if(state.detail)return thread();
  let html=state.mode==='admin'?'<nav class="contact-tabs contact-status-tabs" aria-label="Statut des demandes">'+Object.entries(statuses).map(([s,l])=>'<button data-contact-status="'+s+'" '+(!state.updatesOnly&&state.nextStatus===s?'aria-current="page"':'')+'>'+l+' <span>'+esc(state.list?.counts?.[s]??'')+'</span></button>').join('')+'<button data-contact-filter="updates" '+(state.updatesOnly?'aria-current="page"':'')+'>Réponses de joueurs non lues</button></nav>':'<nav class="contact-tabs" aria-label="Filtrer mes demandes"><button data-contact-filter="all" '+(!state.unreadOnly?'aria-current="page"':'')+'>Toutes mes demandes</button><button data-contact-filter="unread" '+(state.unreadOnly?'aria-current="page"':'')+'>Réponses non lues</button></nav>';
  if(!state.list&&state.error)return html+'<button type="button" class="contact-secondary" data-contact-back>Recharger la liste</button>';
  if(!state.list)return html+'<p role="status">Chargement des demandes…</p>';
  const rows=state.list.items||[];html+='<div class="contact-request-list">'+(rows.length?rows.map(r=>'<button class="contact-request" type="button" data-contact-ticket="'+esc(r.id)+'"><span><strong>Demande n°'+esc(r.number)+' · '+esc(topicLabel(r.area,r.topic))+'</strong>'+(r.unread?'<span class="contact-badge">Nouveau message</span>':'')+'<small>'+esc(r.requester||'')+' · '+esc(when(r.updated_at||r.created_at))+'</small></span><span>'+esc(labels[r.status]||r.status)+(r.awaiting_reply?' · Informations demandées':'')+'</span>'+(r.preview?'<p>'+esc(r.preview)+'</p>':'')+'</button>').join(''):'<p>Aucune demande dans cette liste.</p>')+'</div>';
  if(state.list.next_before)html+='<button class="contact-secondary" type="button" data-contact-more>Voir les demandes précédentes</button>';
  return html;
 }
 function canRemoveMine(d){
  return state.mode==='mine'&&d?.status==='resolved'&&!!d.removal_version;
 }
 function removalActions(d){
  if(!canRemoveMine(d))return '';
  return '<section class="contact-removal" aria-label="Suppression de la demande">'+
   '<button class="contact-secondary" type="button" data-remove-ask>Supprimer de mes demandes</button>'+
   '<div data-remove-confirm hidden role="group" aria-labelledby="remove-question" aria-describedby="remove-info">'+
   '<strong id="remove-question">Supprimer la demande n°'+esc(d.number)+' de ta liste ?</strong>'+
   '<p id="remove-info">La conversation reste conservée pour l’équipe. Elle réapparaîtra ici si l’équipe répond ou rouvre la demande.</p>'+
   '<div class="contact-removal-actions"><button class="contact-secondary" type="button" data-remove-cancel>Annuler</button>'+
   '<button class="contact-secondary" type="button" data-remove-mine>Supprimer de ma liste</button></div></div></section>';
 }
 function confirmRemoval(button,show){
  const area=button.closest('.contact-removal');
  if(!area||!canRemoveMine(state.detail))return;
  area.querySelector('[data-remove-ask]').hidden=show;
  area.querySelector('[data-remove-confirm]').hidden=!show;
  area.querySelector(show?'[data-remove-cancel]':'[data-remove-ask]').focus();
 }
 async function removeMine(button){
  const d=state.detail,previous=state;
  if(!canRemoveMine(d)||!dialog.contains(button)||button.closest('[data-remove-confirm]')?.hidden!==false)return;
  await work(async valid=>{
   if(state.reply||state.replyKey)throw Error('Envoie ou efface ton brouillon avant de supprimer la demande.');
   const receipt=await rpc('site_support_my_remove',{p_id:d.id,p_version:d.removal_version,p_confirm_number:d.number});
   if(!valid())return;
   if(receipt?.id!==d.id||receipt?.action!=='remove')throw Error('Suppression non confirmée. Actualise tes demandes.');
   state.detail=null;state.list=null;
   state.notice='Demande n°'+d.number+' supprimée de ta liste.';
   void sync();
   const page=await rpc('site_support_my_requests',{p_before:null,p_unread:state.unreadOnly});
   if(valid())state.list=page;
  });
  if(state!==previous||!dialog.open||state.mode!=='mine')return;
  const message=dialog.querySelector('[role=alert],.contact-notice[role=status]');
  if(message){message.tabIndex=-1;message.focus();}
 }
 // Ne pas créer de lien actif ni charger de ressource depuis un message privé.
 function webAddress(token){
  // Conserver les parenthèses des chemins, sans les délimiteurs ajoutés dans la phrase.
  let end=token.length;
  const balance={'(':0,'[':0,'{':0},opening={')':'(',']':'[','}':'{'};
  for(const ch of token){
   if(ch in balance)balance[ch]++;
   else if(ch in opening)balance[opening[ch]]--;
  }
  while(end){
   const ch=token[end-1],pair=opening[ch];
   if(pair&&balance[pair]<0)balance[pair]++;
   else if(!/[.,;:!?…'’]/.test(ch))break;
   end--;
  }
  const value=token.slice(0,end);
  if(!/^https?:\/\/[^/?#]/i.test(value)||/[\\\u0000-\u001f\u007f]/.test(value))return '';
  try{
   const url=new URL(value);
   if(!url.hostname||url.username||url.password||url.hostname.split('.').some(part=>!part))return '';
   return value;
  }catch{return '';}
 }
 function messageBody(body){
  const text=String(body??'');
  let count=0;
  // Échapper également les morceaux de texte entre les adresses. L'original reste sélectionnable.
  let html='',start=0;
  for(const hit of text.matchAll(/\bhttps?:\/\/[^\s<>"«»“”]+/gi)){
   const address=webAddress(hit[0]);
   if(!address)continue;
   html+=esc(text.slice(start,hit.index))+'<span class="contact-url">'+esc(address)+'</span>';
   start=hit.index+address.length;
   count++;
  }
  if(!count)return '<p>'+esc(text)+'</p>';
  const buttons=Array.from({length:count},(_,i)=>
   '<button type="button" data-contact-copy="'+i+'">Copier le lien'+(count>1?' '+(i+1):'')+'</button>'
  ).join('');
  return '<p>'+html+esc(text.slice(start))+'</p><div class="contact-copy">'+buttons+'<span role="status"></span></div>';
 }
 let copyNoticeTimer;
 async function copyAddress(button){
  const group=button.parentElement,index=Number(button.dataset.contactCopy);
  const target=group.previousElementSibling.querySelectorAll('.contact-url')[index];
  const conversation=group.closest('.contact-conversation');
  if(!target||conversation.hasAttribute('aria-busy'))return;
  const feedback=group.querySelector('[role=status]');
  clearTimeout(copyNoticeTimer);
  for(const notice of conversation.querySelectorAll('.contact-copy [role=status]'))notice.textContent='';
  conversation.setAttribute('aria-busy','true');
  try{
   await navigator.clipboard.writeText(target.textContent);
   if(!button.isConnected||button.closest('dialog:not([open])'))return;
   feedback.textContent=group.querySelectorAll('button').length>1?'Lien '+(index+1)+' copié':'Lien copié';
   copyNoticeTimer=setTimeout(()=>{feedback.textContent='';},3000);
  }catch{
   if(!button.isConnected||button.closest('dialog:not([open])'))return;
   feedback.textContent='Copie automatique impossible. Sélectionne le lien et copie-le manuellement.';
   if(document.activeElement===button)window.getSelection()?.selectAllChildren(target);
  }finally{
   conversation.removeAttribute('aria-busy');
  }
 }
 function thread(){const d=state.detail,admin=state.mode==='admin',messages=d.conversation?.items||[];return '<button class="contact-secondary" type="button" data-contact-back>← Toutes les demandes</button> <button class="contact-secondary" type="button" data-contact-refresh>Actualiser la conversation</button><div class="contact-thread-heading"><h3>Demande n°'+esc(d.number)+' · '+esc(topicLabel(d.area,d.topic))+'</h3><p>'+esc(labels[d.status]||d.status)+(admin&&d.requester?' · '+esc(d.requester)+(d.requester_type==='streamer'?' · Streamer':' · Viewer'):'')+'</p></div><p class="contact-notice" data-contact-live hidden>De nouveaux messages sont à consulter. Actualise la conversation pour les afficher.</p>'+
  (d.conversation?.community?'<p class="contact-help">Communauté · @'+esc(d.conversation.community.login)+' · '+esc(d.conversation.community.display_name)+'</p>':'')+
  (d.awaiting_reply?'<p class="contact-notice" role="status">L’équipe attend des précisions pour continuer le traitement.</p>':'')+
  (d.conversation?.next_before?'<button class="contact-secondary" data-contact-older type="button">Messages précédents</button>':'')+'<ol class="contact-conversation" aria-label="Conversation">'+messages.map(m=>'<li class="contact-message contact-message-'+(m.kind==='staff'?'staff':'requester')+'"><div><strong>'+esc(authorLabel(m.author)|| (m.kind==='staff'?'L’équipe':'Toi'))+'</strong><time>'+esc(when(m.at))+'</time></div>'+messageBody(m.body)+'</li>').join('')+'</ol>'+
  '<form data-contact-reply><label>'+ (admin?'Répondre au demandeur':'Ta réponse')+'<textarea name="reply" rows="4" maxlength="8000" required>'+esc(state.reply)+'</textarea></label>'+(admin?'<div class="contact-reply-options"><label><input type="checkbox" name="awaiting" '+(state.awaiting?'checked':'')+'> Demander des informations complémentaires</label><label><input type="checkbox" name="resolve" '+(state.resolve?'checked':'')+'> Marquer la demande résolue après cette réponse</label></div>':'<p class="contact-help">Ta réponse sera ajoutée à cette conversation et signalée à l’équipe.</p>')+'<button class="contact-primary" type="submit">Envoyer la réponse</button></form>'+
  removalActions(d)+
  (admin?'<details class="contact-internal"><summary>Traitement et notes internes</summary><form data-contact-treatment><label>Statut<select name="status">'+Object.entries(statuses).map(([v,l])=>'<option value="'+v+'" '+(state.nextStatus===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label>Note interne · visible uniquement par l’équipe<textarea name="note" rows="3" maxlength="2000">'+esc(state.note)+'</textarea></label><button class="contact-secondary" type="submit">Enregistrer le traitement</button></form><ul class="contact-history">'+(d.history||[]).map(h=>'<li>'+esc(when(h.at))+' · '+esc(authorLabel(h.actor))+' · '+esc(labels[h.status]||h.status)+(h.note?'<p>'+esc(h.note)+'</p>':'')+'</li>').join('')+'</ul></details>':'');}
 function memberRow(m){const chosen=state.choices[m.user_id]||{role:m.role||'support',enabled:m.enabled!==false};return '<article class="contact-member"><div><strong>'+esc(m.name)+'</strong>'+(m.role==='owner'?'<p>Administrateur fondateur · accès conservé</p>':'')+'</div>'+(m.role==='owner'?'':'<label>Accès<select data-contact-member-role="'+esc(m.user_id)+'"><option value="support" '+(chosen.role==='support'?'selected':'')+'>Traitement des demandes</option><option value="admin" '+(chosen.role==='admin'?'selected':'')+'>Administration du site</option></select></label><label><input type="checkbox" data-contact-member-enabled="'+esc(m.user_id)+'" '+(chosen.enabled?'checked':'')+'> Actif</label><button type="button" class="contact-secondary" data-contact-member-save="'+esc(m.user_id)+'">Enregistrer</button>')+'</article>';}
 function permissions(){if(!caps?.permissions)return '<p>Accès réservé aux administrateurs du site.</p>';return '<p>Gérez l’accès au traitement des demandes et au panneau d’administration du site. Les droits des autres espaces restent gérés séparément.</p><form class="contact-search" data-contact-search><label>Rechercher un compte Twitch déjà connecté<input name="search" minlength="2" maxlength="80" required value="'+esc(state.search)+'" autocomplete="off"></label><button class="contact-secondary" type="submit">Rechercher</button></form>'+(state.members?'<div class="contact-members">'+state.members.members.map(memberRow).join('')+'</div>'+ (state.search?'<h3>Résultats de recherche</h3><div class="contact-members">'+(state.members.matches.filter(m=>!state.members.members.some(n=>n.user_id===m.user_id)).map(memberRow).join('')||'<p>Aucun autre compte correspondant.</p>')+'</div>':''):'<p role="status">Chargement des permissions…</p>');}
 function paint(){const pane=surface();if(pane===dialog&&!dialog.open)return;if(pane!==dialog&&!pane?.isConnected)return;pane.classList.toggle('contact-dialog-admin',isAdmin());let content;
  if(identityState==='checking')content='<p role="status">Vérification de la connexion…</p>';
  else if(identityState==='failed')content='<p class="contact-error" role="alert">Impossible de vérifier ta connexion pour le moment.</p><button class="contact-primary" type="button" data-contact-retry>Réessayer</button>';
  else if(!actor)content='<p>Connecte-toi avec Twitch pour envoyer et retrouver tes demandes.</p><button class="contact-primary" type="button" data-contact-signin>Connexion Twitch</button>';
  else if(isAdmin()&&!caps?.staff)content='<p>Accès réservé à l’équipe du site.</p>';
  else content=state.mode==='new'?form():state.mode==='permissions'?permissions():list();
  pane.innerHTML=top()+(state.error?'<p class="contact-error" role="alert">'+esc(state.error)+'</p>':'')+(state.notice?'<p class="contact-notice" role="status">'+esc(state.notice)+'</p>':'')+content;
  if(state.mode==='new')bindCommunity(pane);
  pane.querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=state.busy);
 }
 function open(mode='new',options={}){if(state.busy)return;
  if(isAdmin(mode)&&adminPage&&!embeddedRoot){const url=new URL(adminPage,location.href);if(!['https:','http:'].includes(url.protocol))return;url.hash=mode==='permissions'?'acces':(options.updates?'demandes-reponses':'demandes')+(options.ticket?'/'+encodeURIComponent(options.ticket):'');location.assign(url.href);return;}
  if(embeddedRoot&&isAdmin()&&!isAdmin(mode)){savedAdminState=state;state=fresh();}
  if(!dialog.open)trigger=document.activeElement;
  state.error='';state.notice='';state.mode=mode;state.detail=null;state.list=null;state.members=null;state.nextStatus='new';panelRun++;
  if(options.area&&topics[options.area]){if(state.area!==options.area){state.community=null;state.communityQuery='';state.requestKey=null;}state.area=options.area;state.topic=options.topic||'';}if(options.deletion){state.area='tcg';state.topic='other';state.body='Je souhaite demander la suppression de ma carte Viewer et de ses exemplaires. Je souhaite conserver mon compte joueur.';state.requestKey=null;}
  state.unreadOnly=!!options.unread;state.updatesOnly=!!options.updates;
  if(!(embeddedRoot&&isAdmin())&&!dialog.open)dialog.showModal();paint();
  if(actor&&options.ticket)void loadTicket(options.ticket);
  else if(actor&&mode!=='new')void loadList();else void sync();
 }
 async function work(fn){if(state.busy)return;const n=++panelRun,e=epoch;state.busy=true;state.error='';state.notice='';window.dispatchEvent(new Event('site:support-busy-change'));paint();try{await fn(()=>n===panelRun&&e===epoch);}catch(error){if(n===panelRun&&e===epoch&&error?.message!=='session_changed')state.error=error?.message||'Action indisponible. Réessaie.';}finally{if(n===panelRun&&e===epoch){state.busy=false;window.dispatchEvent(new Event('site:support-busy-change'));paint();resumeRoute();}}}
 async function loadList(append=false){if(!actor)return;
  if(state.mode==='admin'&&state.ticket){const id=state.ticket;state.ticket=null;return loadTicket(id);}
  await work(async valid=>{
  let result;if(state.mode==='permissions')result=await rpc('site_support_admin_members',{p_search:state.search});
  else result=await rpc(state.mode==='admin'?'site_support_admin_list':'site_support_my_requests',state.mode==='admin'?{p_status:state.nextStatus,p_before:append?state.list?.next_before:null,p_updates:state.updatesOnly}:{p_before:append?state.list?.next_before:null,p_unread:state.unreadOnly});
  if(!valid())return;if(state.mode==='permissions')state.members=result;else{if(append)result.items=[...(state.list?.items||[]),...result.items];state.list=result;}
 });}
 async function loadTicket(id,older=false,keepDraft=false){await work(async valid=>{const admin=state.mode==='admin',result=await rpc(admin?'site_support_admin_detail':'site_support_my_detail',{p_id:id,p_before:older?state.detail?.conversation?.next_before:null});if(!valid())return;
  if(older){state.detail.conversation={...state.detail.conversation,items:[...result.conversation.items,...state.detail.conversation.items],next_before:result.conversation.next_before};}
  else{state.detail=result;if(!keepDraft){state.note=result.internal_note||'';state.nextStatus=result.status;state.reply='';state.replyKey=null;state.awaiting=false;state.resolve=false;}}
  void sync();
 });}
 async function submit(){
  const field=surface().querySelector('[data-contact-form] [name=community]');
  const selected=state.area==='tcg'?state.community:null;
  if(field&&(selected?field.value!=='@'+selected.login:field.value.trim())){
   field.setCustomValidity('Sélectionne une suggestion ou efface le champ.');field.reportValidity();return;
  }
  await work(async valid=>{
  state.requestKey ||=key();
  const args={p_area:state.area,p_topic:state.topic,p_message:state.body,p_request:state.requestKey,p_origin:host,p_requester_type:state.requesterType};
  const result=selected?await rpc('site_support_submit_community',{...args,p_dcg_id:selected.dcg_id,p_login:selected.login,p_expected_actor:actor}):await rpc('site_support_submit',args);
  if(!valid())return;
  state.community=null;state.communityQuery='';
  state.mode='mine';state.body='';state.requestKey=null;state.detail=await rpc('site_support_my_detail',{p_id:result.id});state.notice='Ta demande n°'+result.number+' a été envoyée. Tu retrouveras cette conversation dans « Mes demandes ».';void sync();
 });}
 async function sendReply(){await work(async valid=>{const admin=state.mode==='admin';state.replyKey ||=key();const args={p_id:state.detail.id,p_message:state.reply,p_request:state.replyKey};if(admin)Object.assign(args,{p_version:state.detail.version,p_awaiting:state.awaiting,p_resolve:state.resolve});const result=await rpc(admin?'site_support_admin_reply':'site_support_my_reply',args);if(!valid())return;state.detail=result;state.note=result.internal_note||'';state.nextStatus=result.status;state.reply='';state.replyKey=null;state.awaiting=false;state.resolve=false;state.notice='Réponse envoyée.';void sync();});}
 async function treatment(){await work(async valid=>{const r=await rpc('site_support_admin_update',{p_id:state.detail.id,p_version:state.detail.version,p_status:state.nextStatus,p_note:state.note});if(!valid())return;state.detail=r;state.notice='Traitement enregistré.';void sync();});}
 async function saveMember(id){await work(async valid=>{const known=state.members.members.find(m=>m.user_id===id),choice=state.choices[id]||{role:known?.role||'support',enabled:known?.enabled!==false};const r=await rpc('site_support_admin_set_role',{p_user:id,p_role:choice.role,p_enabled:choice.enabled,p_version:known?.version||null});if(!valid())return;state.members=r;state.search='';state.choices={};state.notice='Permission enregistrée.';void sync();});}
 function onInput(e){const el=e.target;if(el.name==='message'){state.body=el.value;state.requestKey=null;}if(el.name==='reply'){state.reply=el.value;state.replyKey=null;}if(el.name==='note')state.note=el.value;if(el.name==='search')state.search=el.value;}
 function onChange(e){const el=e.target;if(el.name==='area'){state.community=null;state.communityQuery='';state.area=el.value;state.topic='';state.requestKey=null;paint();}if(el.name==='topic'){state.topic=el.value;state.requestKey=null;}if(el.name==='requesterType'){state.requesterType=el.value;if(!availableTopics().some(t=>t[0]===state.topic))state.topic='';state.requestKey=null;paint();}if(el.name==='status')state.nextStatus=el.value;
  if(el.name==='awaiting'||el.name==='resolve'){state[el.name]=el.checked;state[el.name==='awaiting'?'resolve':'awaiting']=false;state.replyKey=null;paint();}
  const id=el.dataset.contactMemberRole||el.dataset.contactMemberEnabled;if(id){const existing=state.members.members.find(m=>m.user_id===id);state.choices[id]||={role:existing?.role||'support',enabled:existing?.enabled!==false};if(el.dataset.contactMemberRole)state.choices[id].role=el.value;else state.choices[id].enabled=el.checked;}
 }
 function onSubmit(e){e.preventDefault();if(e.target.matches('[data-contact-form]'))void submit();if(e.target.matches('[data-contact-reply]'))void sendReply();if(e.target.matches('[data-contact-treatment]'))void treatment();if(e.target.matches('[data-contact-search]'))void loadList();}
 function onClick(e){const b=e.target.closest('button');if(!b||state.busy)return;
  if(b.hasAttribute('data-contact-copy'))return void copyAddress(b);
  if(b.hasAttribute('data-remove-ask'))return confirmRemoval(b,true);
  if(b.hasAttribute('data-remove-cancel'))return confirmRemoval(b,false);
  if(b.hasAttribute('data-remove-mine'))return void removeMine(b);
  if(b.hasAttribute('data-contact-close'))dialog.close();if(b.hasAttribute('data-contact-retry'))void retryIdentity();
  if(b.hasAttribute('data-contact-signin')){try{sessionStorage.setItem('site:contact:return',JSON.stringify({mode:state.mode,at:Date.now()}));}catch{}if(host==='site')void window.DEADELUSTV_AUTH?.signIn();else void window.TCGAuth?.signIn();}
  if(b.dataset.contactMode){
   const mode=b.dataset.contactMode;
   if(direct&&contactMode()&&!isAdmin(mode))history.replaceState(history.state,'',mode==='mine'?'#mes-demandes':'#contact');
   open(mode);
  }
  if(b.dataset.contactStatus){state.nextStatus=b.dataset.contactStatus;state.detail=null;state.list=null;state.updatesOnly=false;void loadList();}
  if(b.dataset.contactFilter){state.updatesOnly=b.dataset.contactFilter==='updates';state.unreadOnly=b.dataset.contactFilter==='unread';state.list=null;void loadList();}
  if(b.dataset.contactTicket)void loadTicket(b.dataset.contactTicket);if(b.hasAttribute('data-contact-more'))void loadList(true);
  if(b.hasAttribute('data-contact-back')){state.detail=null;state.list=null;state.error='';state.nextStatus='new';void loadList();}
  if(b.hasAttribute('data-contact-older'))void loadTicket(state.detail.id,true);if(b.hasAttribute('data-contact-refresh'))void loadTicket(state.detail.id,false,true);if(b.dataset.contactMemberSave)void saveMember(b.dataset.contactMemberSave);
 }
 function bind(root){if(boundRoots.has(root))return;boundRoots.add(root);for(const [name,handler] of [['input',onInput],['change',onChange],['submit',onSubmit],['click',onClick]])root.addEventListener(name,handler);}
 bind(dialog);
 dialog.addEventListener('cancel',e=>{if(state.busy)e.preventDefault();});
 dialog.addEventListener('close',()=>{
  if(dialog.open)return;
  panelRun++;state.error='';
  if(embeddedRoot?.isConnected&&savedAdminState){state=savedAdminState;savedAdminState=null;paint();}
  if(direct&&contactMode())leaveContact();
  else if(trigger?.isConnected)trigger.focus();
  trigger=null;
 });
 document.addEventListener('click',e=>{const el=e.target.closest('[data-contact-open],[data-contact-mine-open],[data-contact-admin-open]');if(!el)return;e.preventDefault();open(el.hasAttribute('data-contact-admin-open')?'admin':el.hasAttribute('data-contact-mine-open')?'mine':'new',{area:el.dataset.contactArea,topic:el.dataset.contactTopic,deletion:el.hasAttribute('data-contact-deletion'),unread:el.hasAttribute('data-contact-unread-only'),updates:el.hasAttribute('data-contact-updates')});});
 window.addEventListener(host==='site'?'deadelustv:auth-change':'tcg:auth-change',()=>{clearIdentity();void sync();});
 if(host==='site')window.addEventListener('deadelustv:verification-pending',()=>clearIdentity('failed'));
 window.addEventListener('focus',()=>{if(actor)void sync();});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&actor)void sync();});
 setInterval(()=>{if(actor&&!document.hidden)void sync();},45000);
 // Les ouvertures depuis le menu et le pied de page ne changent pas l’adresse.
 const sitePage=host==='site'&&!!document.getElementById('main-content');
 let direct=false,pendingRoute=false,returnHash='#accueil';
 function contactMode(hash=location.hash){
  const h=hash.replace(/^#\/?/,'');
  return h==='mes-demandes'?'mine':h==='contact'?'new':null;
 }
 function leaveContact(){
  direct=false;
  // Revenir uniquement dans ce document, jamais vers un site extérieur.
  const nav=window.navigation,entries=nav?.entries(),current=nav?.currentEntry?.index??0;
  for(let i=current-1;i>=0;i--){
   const entry=entries[i];
   if(!entry?.sameDocument||!entry.url)break;
   const url=new URL(entry.url);
   if(url.pathname!==location.pathname||url.search!==location.search)break;
   if(contactMode(url.hash))continue;
   if((url.hash||'#accueil')!==returnHash)break;
   history.go(i-current);
   return;
  }
  const oldURL=location.href;
  history.replaceState(history.state,'',returnHash);
  window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:location.href}));
 }
 function resumeRoute(){if(pendingRoute&&!state.busy)route();}
 function route(event){
  const mode=contactMode();
  if(sitePage&&mode&&event?.oldURL){
   const hash=new URL(event.oldURL).hash;
   if(!contactMode(hash))returnHash=/^#[\w/-]+$/.test(hash)&&!['#main-content','#administration'].includes(hash)?hash:'#accueil';
  }
  if(sitePage&&(mode||direct)&&state.busy){pendingRoute=true;return;}
  pendingRoute=false;
  if(mode){direct=sitePage;open(mode);return;}
  if(direct){
   direct=false;trigger=null;
   if(dialog.open)dialog.close();
  }
  if(/^#\/?administration$/.test(location.hash))open('admin');
 }
 window.addEventListener('hashchange',route);window.SiteContact={open:options=>open('new',options),openMine:()=>open('mine'),openAdmin:()=>open('admin'),refresh:sync,get busy(){return state.busy;},
 mountAdmin(root,options={}){if(state.busy||dialog.open)return false;embeddedRoot=root;root.classList.add('contact-dialog','contact-inline');root.setAttribute('role','region');root.setAttribute('aria-labelledby','contact-inline-title');bind(root);if(!isAdmin())state=savedAdminState||{...fresh(),mode:'admin'};savedAdminState=null;if(options.updatesOnly||options.ticket){state.updatesOnly=!!options.updatesOnly;state.ticket=options.ticket;state.list=null;state.detail=null;}paint();if(actor&&!state.list&&!state.detail)void loadList();else if(!actor)void sync();return true;},
 unmountAdmin(){if(state.busy)return false;if(embeddedRoot){if(isAdmin())savedAdminState=state;embeddedRoot.replaceChildren();embeddedRoot=null;if(isAdmin())state=fresh();panelRun++;}return true;}};
 let restored=false;try{const saved=sessionStorage.getItem('site:contact:return');if(saved){sessionStorage.removeItem('site:contact:return');const previous=JSON.parse(saved);if(!contactMode()&&previous.at<=Date.now()&&Date.now()-previous.at<15*60*1000){open(previous.mode==='mine'?'mine':'new');restored=true;}}}catch{}
 if(!restored){route();let saved=false;try{saved=localStorage.getItem('sb-supabase-auth-token')!==null;}catch{}if(window.TCGAuth?.user||saved)void sync();}
})();
