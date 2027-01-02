/* Shared, access-token-only window broker. The portal alone owns/renews its refresh token. */
(() => {
 'use strict';
 const test=location.hostname==='127.0.0.1'||location.hostname==='localhost';
 const site=test?new URL(window.DCG_LOCAL_ORIGINS?.site||location.origin).origin:'https://deadelustv.pages.dev';
 const game=test?new URL(window.DCG_LOCAL_ORIGINS?.game||location.origin).origin:'https://tcg.yekelle-boulet.workers.dev';
 if(test&&[site,game].some(value=>{const u=new URL(value);return u.protocol!=='http:'||!['127.0.0.1','localhost'].includes(u.hostname);}))throw Error('Origines locales explicites requises.');
 const project='https://supabase.deadelustv.com',key='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk1MTAzMDYzLCJleHAiOjE5NTI3ODMwNjN9.njBxU87Atz3dzMAV0dRldOB4mmSMeU4ZltVGq3cy1EQ';
 // Un ancien lien de session ne doit jamais initialiser le relais Viewer.
 if(new URLSearchParams(location.search).has('admin_session')){
  window.DCGSession=Object.freeze({
   kind:'refused',
   connectGame:async()=>{throw Error('Lien de connexion obsolète.');},
   returnToPortal:()=>location.replace(site+'/#tcg')
  });
  return;
 }
 const uid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 const inviteCode=x=>typeof x==='string'&&/^[a-z0-9]{6}$/i.test(x)&&/[a-z]/i.test(x);
 function invitePath(code,dcg,invitation){
  if(inviteCode(code)&&(!dcg||uid(dcg))&&!invitation)return 'tcg/rejoindre/'+code.toLowerCase();
  if(!code&&uid(dcg)&&uid(invitation))return 'tcg/rejoindre/'+dcg+'/'+invitation;
  if(typeof code==='string'&&/^[0-9]{1,32}$/.test(code)&&!dcg&&!invitation)return 'tcg/rejoindre/chaine/'+code;
  return null;
 }
 function invitationHref(code,dcg,invitation){
  const path=invitePath(code,dcg,invitation);if(!path)return null;
  const url=new URL(site);url.hash=path;return url.href;
 }
 function returnToInvitation(code,dcg,invitation){
  const url=invitationHref(code,dcg,invitation);if(!url)return false;
  location.assign(url);return true;
 }
 function guestInvitation(params){
  if(location.hash.split('?')[0]!=='#/rejoindre'||[...params.keys()].some(k=>!['chaine','dcg','invitation'].includes(k)||params.getAll(k).length!==1))return false;
  return Boolean(invitePath(params.get('chaine'),params.get('dcg'),params.get('invitation')));
 }
 const routeCodes=new Map();
 let verifiedRoute=null,verifiedScope,saveRoute=()=>{};
 const codeValue=value=>inviteCode(value)?value.toLowerCase():null;
 const routes=new Set(['aide','actualites','gestion','admin-clips','admin-drops','boosters','catalogue','constellation','communes','echanges','laboratoire','marche','mes-cartes','preparer-tcg','profil','rejoindre','streamer','streamer-creation','streamer-cartes','streamer-viewers','validation-viewer']);
 const canOpenRoute=route=>routes.has(route);
 const uuidFilters=new Map([['catalogue','collection'],['communes','booster'],['marche','enchere'],['echanges','offre'],['actualites','id']]);
 const literalFilters=new Map([['catalogue',['possession','owned']],['streamer-cartes',['personal','1']],['laboratoire',['tab','skins']],['mes-cartes',['tab','skins']],['profil',['carte','viewer']],['streamer',['commencer','1']]]);
 // Seule la Constellation accepte aussi un nom. Le jeu le résout dans le DCG ouvert.
 function isCollectionName(value){
  return value===value.trim()&&/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .·’'()!+_-]{0,99}$/u.test(value);
 }
 function routeFilters(route,params){
  if(route==='constellation')route='catalogue';
  const source=new URLSearchParams(params), valid=new URLSearchParams();
  const uuidField=uuidFilters.get(route);
  if(uuidField&&source.getAll(uuidField).length===1&&uid(source.get(uuidField)))valid.set(uuidField,source.get(uuidField));
  if(route==='catalogue'&&!valid.has('collection')){
   const names=source.getAll('collection');
   if(names.length===1&&isCollectionName(names[0]))valid.set('collection',names[0]);
  }
  if(route==='catalogue'&&source.getAll('carte').length===1&&uid(source.get('carte')))valid.set('carte',source.get('carte'));
  const literal=literalFilters.get(route);
  if(literal&&source.getAll(literal[0]).length===1&&source.get(literal[0])===literal[1])valid.set(...literal);
  return valid;
 }
 function rememberCode(dcgId,code){
  const normalized=codeValue(code);
  if(uid(dcgId)&&normalized)routeCodes.set(dcgId.toLowerCase(),normalized);
 }
 function hashParts(){
  const [route,query='']=location.hash.split('?');
  return {route:route.slice(2),params:new URLSearchParams(query)};
 }
 function routeContext(){
  const {params}=hashParts();
  const dcgCode=codeValue(params.get('chaine'));
  if(dcgCode){
   if(verifiedRoute?.dcgCode===dcgCode)return {dcgId:verifiedRoute.dcgId,dcgCode};
   const known=viewerBridgeReady?[...routeCodes].find(([id,code])=>code===dcgCode&&(verifiedScope===null||verifiedScope===id)):null;
   return {dcgId:known?.[0]||null,dcgCode};
  }
  const dcg=params.get('dcg');
  return uid(dcg)?{dcgId:dcg,dcgCode:routeCodes.get(dcg.toLowerCase())||null}:{dcgId:null,dcgCode:null};
 }
 function optionCode(id,path,options){
  if(path==='rejoindre'&&uid(options.invitation))return null;
  return codeValue(options.dcgCode)||(path==='rejoindre'?codeValue(options.inviteCode):null)||(uid(id)?routeCodes.get(id.toLowerCase())||null:null);
 }
 async function resolveCode(code,client){
  const input={p_code:code};
  let data;
  if(client){
   const response=await client.rpc('tcg_dcg_invitation_by_code',input);
   if(!response.error)data=response.data;
  }else{
   const response=await fetch(project+'/rest/v1/rpc/tcg_dcg_invitation_by_code',{method:'POST',
    headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(input),
    cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});
   if(response.ok)data=await response.json();
  }
  if(!uid(data?.dcg_id))throw Error('Code du DCG indisponible.');
  return data.dcg_id.toLowerCase();
 }
 let viewerBridgeReady=false;
 const peers=new Map();let epoch=0;
 const globalRoutes=new Set(['streamer','streamer-creation']);
 const bridgeKey='dcg:portal-window-binding';
 const approvalsKey='dcg:portal-approved-windows';let approvals=[];
 const streamerLoginKey='dcg:streamer-login-until';
 const streamerLoginDuration=15*60*1000;
 const frameHash='#tcg/jeu', frameReturnKey='dcg:frame-return';
 let frame=null,openRun=0,streamerReturnUntil=0,restoring=false;
 if(location.origin===site)try{
  streamerReturnUntil=Number(sessionStorage.getItem(streamerLoginKey));
  sessionStorage.removeItem(streamerLoginKey);
 }catch{}
 if(location.origin===site)try{const saved=JSON.parse(sessionStorage.getItem(approvalsKey));if(Array.isArray(saved))approvals=saved.filter(p=>uid(p.nonce)&&uid(p.actor)&&(uid(p.dcg)||p.dcg===null)).slice(-64);}catch{}
 const saveApprovals=()=>{try{sessionStorage.setItem(approvalsKey,JSON.stringify(approvals.map(({nonce,dcg,actor,session_id})=>({nonce,dcg,actor,session_id}))));}catch{}};
 function sessionId(token){
  try{const value=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).session_id;if(uid(value))return value;}catch{}
  throw Error('Session Viewer invalide.');
 }
 function safeHash(){
  const [route,query='']=location.hash.split('?');if(!/^#\/[a-z-]+$/.test(route))return '#/streamer';
  const from=new URLSearchParams(query),to=new URLSearchParams();
  const code=codeValue(from.get('chaine'));
  if(code)to.set('chaine',code);
  else if(uid(from.get('dcg')))to.set('dcg',from.get('dcg'));
  if(route==='#/rejoindre'&&uid(from.get('invitation')))to.set('invitation',from.get('invitation'));
  for(const [name,value] of routeFilters(route.slice(2),from))to.set(name,value);
  return route+(to.size?'?'+to:'');
 }
 function href(id,path='boosters',options={}){
  const code=optionCode(id,path,options);
  if(!canOpenRoute(path)||!(uid(id)||id===null&&(code||globalRoutes.has(path))))throw Error('Destination DCG invalide.');
  const params=new URLSearchParams(code?{chaine:code}:id?{dcg:id}:{});
  for(const [name,value] of routeFilters(path,options))params.set(name,value);
  if(path==='rejoindre'&&uid(options.invitation)&&!code)params.set('invitation',options.invitation);
  return game+'/#/'+path+'?'+params;
 }
 function portalHref(dcg,entry){
  const u=new URL(site);
  if(entry==='streamer')u.searchParams.set('streamer_entry','1');
  else{
   const current=routeContext();
   const code=current.dcgCode&&(!dcg||!current.dcgId||current.dcgId===dcg)?current.dcgCode:routeCodes.get(String(dcg).toLowerCase());
   if(code){
    const {route,params}=hashParts();
    if(route==='rejoindre'){u.hash='tcg/rejoindre/'+code;return u.href;}
    if(canOpenRoute(route)){
     let path='tcg/ouvrir/'+code+'/'+route;
     for(const [name,value] of routeFilters(route,params))path+='/'+name+'/'+encodeURIComponent(value);
     u.hash=path;return u.href;
    }
    u.searchParams.set('dcg_return',code);
   }else if(uid(dcg))u.searchParams.set('dcg_return',dcg);
  }
  u.hash='tcg';return u.href;
 }
 function viewerSessionError(){
  const error=Error('Reconnecte-toi avec Twitch pour continuer.');
  error.code='viewer_session_unverified';
  return error;
 }
 function closeFrame(){
  if(!frame)return;
  const {element,target,inert,focus}=frame;
  frame=null;
  peers.delete(target);
  element.remove();
  for(const node of inert)node.inert=false;
  if(focus?.isConnected)focus.focus({preventScroll:true});
 }
 function mountFrame(url,peer,state,replace){
  closeFrame();
  const focus=document.activeElement,element=document.createElement('iframe'),inert=[];
  element.className='dcg-game-frame';
  element.title='DeadelusTV DCG';
  element.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation');
  element.setAttribute('allow','clipboard-write; fullscreen');
  element.referrerPolicy='no-referrer';
  for(const node of document.body.children){
   if(node.inert||['SCRIPT','STYLE','LINK'].includes(node.tagName))continue;
   node.inert=true;inert.push(node);
  }
  document.body.append(element);
  const target=element.contentWindow;
  frame={element,target,inert,focus,state,peer};
  peers.set(target,peer);
  const stateWithGame={...history.state,dcgFrame:state};
  if(replace)history.replaceState(stateWithGame,'',frameHash);
  else history.pushState(stateWithGame,'',frameHash);
  element.src=url.href;
  document.documentElement.removeAttribute('data-dcg-opening');
  element.focus({preventScroll:true});
 }
 // Une vérification impossible bloque l'ouverture sans transformer le Viewer en invité.
 async function viewerRead(work){
  let reply;
  try{reply=await work();}catch(error){reply={error};}
  const error=reply.error,status=Number(error?.status);
  if(error&&error.name!=='AuthSessionMissingError'&&
     !['session_not_found','refresh_token_not_found'].includes(error.code)&&
     (!status||status===408||status===429||status>=500)){
   throw Error('Vérification du compte momentanément indisponible. Réessaie dans quelques instants.');
  }
  return reply;
 }
 async function verifiedViewer(client){
  const read=await viewerRead(()=>client.auth.getSession()),session=read.data?.session;
  if(read.error||!session?.access_token||!uid(session.user?.id))return null;
  const {data,error}=await viewerRead(()=>client.auth.getUser(session.access_token));
  if(error||data?.user?.id!==session.user.id)return null;
  return {actor:session.user.id,sid:sessionId(session.access_token),access:session.access_token};
 }
 // Le jeton d’accès n’est ajouté qu’au corps du POST, jamais au lien ou au DOM.
 // Le jeton de renouvellement reste exclusivement sur le portail.
 function gameForm(tab,id,code,access){
  const form=document.createElement('form');
  form.method='post';form.target='_self';form.hidden=true;
  form.action=game+'/api/dcg/session';
  form.addEventListener('formdata',event=>{
   event.formData.set('tab',tab);
   event.formData.set('dcg',id);
   event.formData.set('code',code);
   event.formData.set('access',access);
  },{once:true});
  return form;
 }
 // Page minimale de reprise. Elle ne monte ni l'accueil, ni les écrans de jeu.
 if(location.origin===site&&/^\/dcg-session(?:\.html)?\/?$/.test(location.pathname)){
  const embedded=window.parent!==window;
  const binding=()=>{try{return JSON.parse(sessionStorage.getItem('dcg:game-tab'));}catch{return null;}};
  const valid=(b,tab)=>uid(tab)&&b?.tab===tab&&uid(b.actor)&&uid(b.sid)&&uid(b.dcg)&&
    (b.code===''||codeValue(b.code)===b.code);
  const terminal=()=>Object.assign(Error('Reconnexion nécessaire.'),{terminal:true});
  function result(reply){
   if(reply.error){
    const status=Number(reply.error.status);
    if([400,401,403,422].includes(status))throw terminal();
    throw Error('Vérification indisponible.');
   }
   return reply.data;
  }
  let sdk;
  function getAuth(){
   if(!sdk)sdk=new Promise((resolve,reject)=>{
    if(window.supabase?.createClient)return resolve();
    const script=document.createElement('script');
    script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.76.1';
    script.onload=resolve;script.onerror=()=>reject(Error('Module inaccessible.'));
    document.head.append(script);
   }).then(()=>window.supabase.createClient(project,key,{
    auth:{flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:false},
    global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',
     credentials:'omit',signal:AbortSignal.timeout(8000)})}
   }).auth).catch(error=>{sdk=null;throw error;});
   return sdk;
  }
  async function verifiedAccess(check){
   const auth=await getAuth();
   // getSession relit le stockage sous le verrou du SDK, y compris au réveil.
   let session=check(result(await auth.getSession())?.session);
   if(session.expires_at*1000<=Date.now()+60000)
    session=check(result(await auth.refreshSession())?.session);
   const user=result(await auth.getUser(session.access_token))?.user;
   if(user?.id!==session.user.id)throw terminal();
   const last=check(result(await auth.getSession())?.session);
   if(last.access_token!==session.access_token||!(last.expires_at*1000>Date.now()+15000))
    throw Error('Accès en cours de remplacement.');
   return last.access_token;
  }
  function locked(read){
   if(!navigator.locks?.request)return read();
   return navigator.locks.request('dcg:portal-renew',{signal:AbortSignal.timeout(15000)},read);
  }
  function acquire(b){
   return locked(()=>verifiedAccess(session=>{
    if(binding()?.tab!==b.tab||session?.user?.id!==b.actor||!session.access_token||
       session.access_token.length>3900||sessionId(session.access_token)!==b.sid)throw terminal();
    return session;
   }));
  }
  if(embedded){
   // Aucun accès à la liaison approuvée en stockage partitionné. Le jeu peut
   // alors passer ici en page principale sans passer par l'accueil.
   let used=false;
   window.addEventListener('message',async event=>{
    const m=event.data;
    if(used||parent!==top||event.origin!==game||event.source!==parent||
       m?.kind!=='dcg-renew'||!uid(m.request)||!uid(m.tab))return;
    used=true;
    const b=binding();
    const reply=(status,access_token)=>parent.postMessage({kind:'dcg-renewed',request:m.request,status,access_token},game);
    try{
     if(!valid(b,m.tab)||!localStorage.getItem('sb-supabase-auth-token'))return reply('partitioned');
    }catch{return reply('partitioned');}
    try{reply('ok',await acquire(b));}catch(e){
     reply(e.terminal?'ended':e.name==='SecurityError'?'partitioned':'temporary');
    }
   });
   return;
  }
  const b=binding(),params=new URLSearchParams(location.hash.slice(1));
  const status=document.querySelector('[role=status]'),retry=document.querySelector('button'),back=document.querySelector('a');
  // Adresse générique du jeu, uniquement en page principale. Aucune destination
  // ni identité n'est fournie par le lien. Le choix reste sur le portail.
  if(params.size===1&&uid(params.get('open'))&&!location.search){
   const tab=params.get('open'),start=location.href;
   const list=document.getElementById('spaces'),independent=document.getElementById('independent');
   independent.href=game+'/#/boosters?independent='+tab;
   independent.hidden=false;
   if(!document.referrer.startsWith(game+'/')){
    status.textContent='Ouvre ton DCG depuis le portail ou connecte-toi directement au jeu.';
    back.hidden=false;
    return;
   }
   let actor,sid,busy=false,done=false,attempt=0,timer,choice=null;
   const current=()=>!done&&location.href===start;
   function check(session){
    if(!current()||!uid(session?.user?.id)||!session.access_token||session.access_token.length>3900)throw terminal();
    let sessionKey;
    try{sessionKey=sessionId(session.access_token);}catch{throw terminal();}
    if(actor&&(actor!==session.user.id||sid!==sessionKey))throw terminal();
    actor=session.user.id;sid=sessionKey;
    return session;
   }
   async function read(access,name,input){
    const response=await fetch(project+'/rest/v1/rpc/'+name,{
     method:'POST',headers:{apikey:key,Authorization:'Bearer '+access,'Content-Type':'application/json'},
     body:JSON.stringify(input),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)
    });
    if([400,401,403,422].includes(response.status))throw terminal();
    if(!response.ok)throw Error('Communautés indisponibles.');
    return response.json();
   }
   async function spaces(){
    const access=await verifiedAccess(check);
    const data=await read(access,'tcg_my_dcg_spaces',{});
    if(data?.actor_id!==actor||!Array.isArray(data.items))throw terminal();
    const items=data.items.filter(i=>uid(i?.dcg_id)&&['active','owner'].includes(i.membership));
    const selected=choice?items.find(i=>i.dcg_id===choice):items.length===1?items[0]:null;
    let code='';
    if(selected){
     const codes=await read(access,'tcg_dcg_route_codes',{p_dcg_ids:[selected.dcg_id]});
     if(!Array.isArray(codes))throw terminal();
     code=codeValue(codes.find(row=>row?.dcg_id===selected.dcg_id)?.code)||'';
    }
    const auth=await getAuth(),last=check(result(await auth.getSession())?.session);
    if(last.access_token!==access||!(last.expires_at*1000>Date.now()+15000))throw Error('Accès remplacé.');
    return {access,items,code};
   }
   function finish(message){
    done=true;clearTimeout(timer);list.replaceChildren();list.hidden=retry.hidden=true;
    status.textContent=message;back.hidden=false;
   }
   async function open(){
    if(!current()||busy)return;
    busy=true;clearTimeout(timer);
    retry.hidden=back.hidden=list.hidden=true;list.replaceChildren();
    status.textContent='Recherche de tes DCG…';
    try{
     if(!localStorage.getItem('sb-supabase-auth-token'))throw terminal();
     const {access,items,code}=await locked(spaces);
     if(!current())return;
     if(!items.length||choice&&!items.some(i=>i.dcg_id===choice)){
      finish(choice?'Tu n’as plus accès à ce DCG.':'Tu n’as pas encore de DCG actif.');
      return;
     }
     if(!choice&&items.length>1){
      status.textContent='Choisis le DCG à ouvrir';
      for(const item of items){
       const button=document.createElement('button');
       button.type='button';button.textContent=item.display_name||'DCG '+(list.childElementCount+1);
       button.onclick=()=>{
        if(!button.isConnected||busy||done)return;
        choice=item.dcg_id;attempt=0;void open();
       };
       list.append(button);
      }
      list.hidden=false;
      return;
     }
     const dcg=choice||items[0].dcg_id;
     sessionStorage.setItem('dcg:game-tab',JSON.stringify({tab,dcg,code,actor,sid}));
     const form=gameForm(tab,dcg,code,access);
     document.body.append(form);
     try{
      form.submit();done=true;
      history.replaceState(null,'','/#tcg');
     }finally{form.remove();}
    }catch(error){
     if(!current())return;
     if(error.terminal){
      if(actor){
       finish('La session ou les droits ont changé. Retourne au portail pour vérifier ton compte.');
       return;
      }
      done=true;location.replace(independent.href);return;
     }
     status.textContent='Connexion momentanément indisponible. Tu peux réessayer ou ouvrir le jeu séparément.';
     retry.hidden=back.hidden=false;
     if(attempt<2)timer=setTimeout(open,[2500,10000][attempt++]);
    }finally{busy=false;}
   }
   retry.onclick=()=>{attempt=0;void open();};
   for(const link of [back,independent])link.onclick=event=>{
    if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){done=true;clearTimeout(timer);}
   };
   window.addEventListener('online',()=>{if(!retry.hidden)void open();});
   window.addEventListener('storage',event=>{
    if(!current()||event.key!==null&&event.key!=='sb-supabase-auth-token')return;
    try{check(JSON.parse(event.newValue));}catch{finish('Compte modifié ou déconnecté. Retourne au portail pour continuer.');}
   });
   window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
   void open();
   return;
  }
  const route=canOpenRoute(params.get('route'))&&params.get('route')!=='rejoindre'?params.get('route'):'boosters';
  const matches=valid(b,params.get('binding'))&&params.get('dcg')===b.dcg;
  if(matches){
   const path=['tcg','ouvrir',b.code||b.dcg,route];
   for(const [name,value] of routeFilters(route,params))path.push(name,encodeURIComponent(value));
   back.href='/#'+path.join('/');
  }
  let busy=false,done=false,attempt=0,timer;
  async function resume(){
   if(done||busy)return;
   clearTimeout(timer);
   busy=true;retry.hidden=back.hidden=true;
   try{
    if(!matches)throw terminal();
    const access=await acquire(b);
    if(binding()?.tab!==b.tab)throw terminal();
    const form=gameForm(b.tab,b.dcg,b.code,access);
    document.body.append(form);
    try{
     form.submit();
     done=true;
     history.replaceState(null,'','/#tcg');
     window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
    }finally{form.remove();}
   }catch(error){
    back.hidden=false;
    if(error.terminal){
     done=true;
     status.textContent='La session a pris fin ou le compte a changé. Reconnecte-toi sur le portail pour continuer.';
     return;
    }
    status.textContent='Connexion momentanément indisponible. Ton parcours est conservé.';
    retry.hidden=false;
    if(attempt<2)timer=setTimeout(resume,[2500,10000][attempt++]);
   }finally{busy=false;}
  }
  retry.onclick=()=>{attempt=0;void resume();};
  window.addEventListener('online',resume);
  void resume();
  return;
 }
 async function enterGame(client,viewer,id,url,current){
  if(window.top!==window||location.origin!==site||url.origin!==game||!uid(id))throw viewerSessionError();
  const last=await viewerRead(()=>client.auth.getSession()),session=last.data?.session;
  if(!current())return false;
  if(last.error||window.DEADELUSTV_AUTH.signingOut||session?.user?.id!==viewer.actor||
    sessionId(session.access_token)!==viewer.sid||session.access_token!==viewer.access)throw viewerSessionError();
  if(session.access_token.length>3900)throw Error('La session est trop volumineuse pour ouvrir le jeu.');
  // Un onglet dupliqué peut hériter du sessionStorage. Chaque choix crée sa propre liaison.
  const tab=crypto.randomUUID(),code=new URLSearchParams(url.hash.split('?')[1]).get('chaine')||'';
  sessionStorage.setItem('dcg:game-tab',JSON.stringify({tab,dcg:id,code,actor:viewer.actor,sid:viewer.sid}));
  const form=gameForm(tab,id,code,session.access_token);
  // Le bouton Retour doit retrouver le répertoire sans relancer l’entrée automatique.
  const entry=/^#tcg\/(ouvrir|rejoindre)\//.test(location.hash);
  document.body.append(form);
  try{
   form.submit();
   if(entry){
    history.replaceState(null,'','#tcg');
    window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();},{once:true});
   }
  }finally{form.remove();}
  return true;
 }
 async function openGame(id,path='boosters',options={},beforeOpen,restore=null){
  const run=++openRun,openingEpoch=epoch,from=location.href;
  const code=optionCode(id,path,options),nonce=crypto.randomUUID(),url=new URL(href(id,path,options));
  const client=await window.DEADELUSTV_AUTH.getClient(),viewer=await verifiedViewer(client);
  const current=()=>run===openRun&&openingEpoch===epoch&&from===location.href;
  if(!current())return false;
  if((options.direct&&!viewer)||(options.expectedViewerId&&viewer?.actor!==options.expectedViewerId)||(restore&&viewer?.sid!==restore.sid))throw viewerSessionError();
  if(!viewer){
   if((code&&path!=='rejoindre')||(path==='rejoindre'&&uid(options.invitation)))throw Error('Connecte-toi au portail pour poursuivre.');
   location.assign(code&&path==='rejoindre'?invitationHref(code):url.href);
   return true;
  }
  if(code){
   const resolved=await resolveCode(code,client);
   if(id!==null&&id.toLowerCase()!==resolved)throw Error('Contexte DCG différent.');
   id=resolved;rememberCode(id,code);
  }
  if(!current())return false;
  if(beforeOpen){
   await beforeOpen();
   const fresh=await verifiedViewer(client);
   if(!current()||fresh?.actor!==viewer.actor||fresh.sid!==viewer.sid)throw viewerSessionError();
  }
  if(options.direct===true&&!restore&&!beforeOpen&&path==='boosters'&&uid(id)){
   return enterGame(client,viewer,id,url,current);
  }
  const route=Object.fromEntries(routeFilters(path,options));
  const state={id,path,options:{...route,dcgCode:code,invitation:path==='rejoindre'&&uid(options.invitation)?options.invitation:null},
   actor:viewer.actor,sid:viewer.sid};
  const query=new URLSearchParams(url.hash.split('?')[1]||'');
  query.set('portal_bridge',nonce);query.set('portal_frame','1');
  url.hash='#/'+path+'?'+query;
  if(restore?.oauth)url.searchParams.set('streamer_oauth','return');
  mountFrame(url,{nonce,dcg:id,actor:viewer.actor,session_id:viewer.sid,epoch,framed:true},state,Boolean(restore)||options.replaceEntry===true);
  return true;
 }
 function isFrameState(state){
  return state&&(uid(state.id)||state.id===null)&&canOpenRoute(state.path)&&uid(state.actor)&&uid(state.sid);
 }
 async function restoreFrame(state,oauth=false){
  if(frame||restoring||location.hash!==frameHash)return;
  restoring=true;
  try{
   if(isFrameState(state)&&await openGame(state.id,state.path,{...state.options,expectedViewerId:state.actor},undefined,{sid:state.sid,oauth}))return;
  }catch{}finally{restoring=false;}
  if(!frame&&location.hash===frameHash){
   document.documentElement.removeAttribute('data-dcg-opening');
   location.replace('#tcg');
  }
 }
 function syncFrame(){
  if(location.hash===frameHash){void restoreFrame(history.state?.dcgFrame);return;}
  if(frame)closeFrame();
 }
 function resumeExternalFrame(){
  const url=new URL(location.href),mode=url.searchParams.get('dcg_frame_return');
  const oauth=url.searchParams.get('streamer_oauth')==='frame-return';
  if(mode!=='paypal'&&!oauth){syncFrame();return;}
  let saved=null;
  try{
   saved=JSON.parse(sessionStorage.getItem(frameReturnKey));
   sessionStorage.removeItem(frameReturnKey);
  }catch{}
  const match=saved?.expires>Date.now()&&saved.action===(oauth?'twitch':'paypal')&&isFrameState(saved.state);
  if(oauth)url.searchParams.delete('streamer_oauth');
  if(mode==='paypal')url.searchParams.delete('dcg_frame_return');
  url.hash=match?frameHash:'#tcg';
  history.replaceState(match?{...history.state,dcgFrame:saved.state}:history.state,'',url);
  if(match)void restoreFrame(saved.state,oauth);
 }
 function rememberExternalFrame(action){
  const duration=action==='twitch'?streamerLoginDuration:60*60*1000;
  sessionStorage.setItem(frameReturnKey,JSON.stringify({action,state:frame.state,expires:Date.now()+duration}));
 }
 async function frameMessage(m,p){
  if(frame?.peer!==p||!p.ready||p.epoch!==epoch||location.hash!==frameHash)return;
  if(m.kind==='dcg-frame-route'){
   if(typeof m.hash!=='string'||m.hash.length>512)return;
   const [route,query='']=m.hash.split('?'),path=route.slice(2),params=new URLSearchParams(query);
   if(!route.startsWith('#/')||!canOpenRoute(path))return;
   const code=codeValue(params.get('chaine')),id=params.get('dcg');
   const old=frame.state,attachedCode=old.options.dcgCode;
   if(p.dcg&&((code&&attachedCode&&code!==attachedCode)||(uid(id)&&id!==p.dcg)))return;
   const options={...Object.fromEntries(routeFilters(path,params)),dcgCode:code||attachedCode,
    invitation:path==='rejoindre'&&uid(params.get('invitation'))?params.get('invitation'):null};
   const next={...old,id:p.dcg||(code?null:uid(id)?id:old.id),path,options};
   frame.state=next;
   if(location.hash===frameHash)history.replaceState({...history.state,dcgFrame:next},'');
   return;
  }
  if(m.kind!=='dcg-frame-navigate'||typeof m.href!=='string'||m.href.length>2048)return;
  const url=new URL(m.href);
  if(url.username||url.password)return;
  const client=await window.DEADELUSTV_AUTH.getClient();
  const viewer=await verifiedViewer(client);
  if(frame?.peer!==p||p.epoch!==epoch||location.hash!==frameHash)return;
  if(viewer?.actor!==p.actor||viewer.sid!==p.session_id){
   closeFrame();
   location.replace('#tcg');
   return;
  }
  if(m.action==='portal'&&url.origin===site&&url.pathname==='/'&&/^#tcg(?:\/|$)/.test(url.hash)&&
   [...url.searchParams].every(([key,value])=>url.searchParams.getAll(key).length===1&&
    (key==='streamer_entry'&&value==='1'||key==='dcg_return'&&(uid(value)||Boolean(codeValue(value)))))){
   location.assign(url.href);return;
  }
  if(m.action==='twitch'&&url.origin==='https://id.twitch.tv'&&url.pathname==='/oauth2/authorize'&&!url.hash&&
   url.searchParams.getAll('redirect_uri').length===1&&url.searchParams.get('redirect_uri')===project+'/functions/v1/tcg-streamer-oauth/callback'&&
   url.searchParams.get('response_type')==='code'&&/^[a-f0-9]{64}$/.test(url.searchParams.get('state')||'')){
   rememberExternalFrame('twitch');
   location.assign(url.href);return;
  }
  const navigation=window.DEADELUSTV_PAYPAL_NAVIGATION;
  if(m.action==='paypal'&&navigation?.approvalUrl(url.href)){
   rememberExternalFrame('paypal');
   const home=new URL(location.href);
   home.searchParams.set('dcg_frame_return','paypal');
   navigation.openApproval(url.href,home.href,{resumeFrame:true});
  }
 }

 async function openStreamerLogin(){
  if(location.origin!==site)return false;
  const until=Date.now()+streamerLoginDuration;
  try{sessionStorage.setItem(streamerLoginKey,String(until));}catch{return false;}
  try{
   if(await window.DEADELUSTV_AUTH.signIn()!==false)return true;
   throw Error('Connexion à Twitch impossible.');
  }catch(error){sessionStorage.removeItem(streamerLoginKey);throw error;}
 }
 async function resumeStreamerLogin(actor){
  if(streamerReturnUntil<=Date.now()||!uid(actor))return null;
  streamerReturnUntil=0;
  try{return await openGame(null,'streamer',{commencer:'1',expectedViewerId:actor});}
  catch{return false;}
 }
 if(location.origin===site){
  document.addEventListener('DOMContentLoaded',resumeExternalFrame,{once:true});
  window.addEventListener('popstate',syncFrame);
  window.addEventListener('hashchange',syncFrame);
  window.addEventListener('deadelustv:auth-change',event=>{
   const actor=event.detail?.userId;
   const viewers=[...peers.values(),...approvals];
   if(uid(actor)&&viewers.length&&viewers.every(p=>p.actor===actor))return;
   if(!viewers.length&&uid(actor))return;
   // L'expiration du cache d'affichage n'est pas une déconnexion. Ce test
   // conserve seulement le cadre. Chaque accès exige toujours getUser.
   if(frame&&!actor&&!window.DEADELUSTV_AUTH?.signingOut){
    try{
     const saved=JSON.parse(localStorage.getItem('sb-supabase-auth-token'));
     if(saved?.user?.id===frame.peer.actor&&sessionId(saved.access_token)===frame.peer.session_id)return;
    }catch{}
   }
   epoch++;for(const [target,p]of peers)target.postMessage({kind:'dcg-session-ended',nonce:p.nonce},game);peers.clear();approvals=[];saveApprovals();
   if(frame){closeFrame();if(location.hash===frameHash)location.replace('#tcg');}
  });
  window.addEventListener('message',async e=>{
   const m=e.data;
   if(e.origin!==game||!m||m.realm&&m.realm!=='viewer'||!uid(m.nonce))return;
   let p=peers.get(e.source);
   if(m.kind==='dcg-frame-route'||m.kind==='dcg-frame-navigate'){
    if(p?.framed&&p.nonce===m.nonce&&p.dcg===m.dcg)void frameMessage(m,p).catch(()=>{});
    return;
   }
   if(m.kind!=='dcg-session-request'||!uid(m.request))return;
   if(!p){const saved=approvals.find(p=>p.nonce===m.nonce&&p.dcg===m.dcg);try{if(!saved||e.source.opener!==window)return;}catch{return;}p={...saved,epoch};peers.set(e.source,p);}
   if(m.nonce!==p.nonce||m.dcg!==p.dcg||p.epoch!==epoch)return;
   try{
    const client=await window.DEADELUSTV_AUTH.getClient();
    if(!['read','signout'].includes(m.action))return;
    const s=await client.auth.getSession(),session=s.data?.session;
    const temporary=error=>error&&(!error.status||error.status>=500||[408,429].includes(error.status));
    const later=()=>{
     if(peers.get(e.source)===p)e.source.postMessage({kind:'dcg-session-response',nonce:p.nonce,request:m.request,temporary:true},game);
    };
    if(temporary(s.error))return later();
    if(s.error||!session?.access_token)throw Error('Session absente');
    const verified=await client.auth.getUser(session.access_token),sid=sessionId(session.access_token);
    if(temporary(verified.error))return later();
    if(verified.error||!uid(verified.data?.user?.id)||session.user?.id!==verified.data.user.id)throw Error('Session absente');
    if(p.actor&&p.actor!==session.user.id)throw Error('Compte changé');
    if(p.session_id&&p.session_id!==sid)throw Error('Session changée');
    if(peers.get(e.source)!==p||p.epoch!==epoch||e.source.closed)return;
    if(m.action==='signout'){await client.auth.signOut({scope:'local'});return;}
    if(session.expires_at*1000<=Date.now())return later();
    p.actor=session.user.id;p.session_id=sid;p.ready=true;if(!p.framed){approvals=approvals.map(a=>a.nonce===p.nonce?p:a);saveApprovals();}
    e.source.postMessage({kind:'dcg-session-response',nonce:p.nonce,request:m.request,session:{access_token:session.access_token,expires_at:session.expires_at,session_id:sid,user:{id:p.actor}}},game);
   }catch{if(peers.get(e.source)===p)e.source.postMessage({kind:'dcg-session-response',nonce:p.nonce,request:m.request,session:null},game);}
  });
  let openingAlert=null,clickRun=0;
  document.addEventListener('click',e=>{
   const link=e.target.closest('a[href]');if(!link||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   let u;try{u=new URL(link.href);}catch{return;}if(u.origin!==game)return;
   const [route,query='']=u.hash.slice(2).split('?'),p=new URLSearchParams(query),code=codeValue(p.get('chaine'));
   const hint=link.dataset.dcg, id=p.get('dcg')||(code&&uid(hint)?hint:null);
   if(!canOpenRoute(route)||(!uid(id)&&!(id===null&&(code||globalRoutes.has(route)))))return;
   const direct=link.matches('a.portal-space[data-dcg]');
   const run=++clickRun;
   openingAlert?.remove();openingAlert=null;
   e.preventDefault();void openGame(id,route,{...Object.fromEntries(routeFilters(route,p)),dcgCode:code,invitation:p.get('invitation'),
    direct,expectedViewerId:direct?window.DEADELUSTV_AUTH.userId:null}).catch(error=>{
     if(run!==clickRun||!link.isConnected)return;
     openingAlert=document.createElement('p');openingAlert.setAttribute('role','alert');
     openingAlert.textContent=error.message;link.after(openingAlert);
    });
  });
 }
 async function connectGame(){
  if(location.origin!==game)return null;
  let {route,params}=hashParts();
  let nonce=params.get('portal_bridge'), dcg=params.get('dcg'), code=codeValue(params.get('chaine'));
  const oauthReturn=new URLSearchParams(location.search).get('streamer_oauth')==='return';
  const guest=guestInvitation(params);
  let saved=null,resuming=false;
  try{saved=JSON.parse(sessionStorage.getItem(bridgeKey));}catch{}
  if(!nonce&&saved?.version===1&&saved.site===site&&saved.game===game&&uid(saved.nonce)&&(uid(saved.dcg)||saved.dcg===null)&&
   (code?code===saved.code:!guest||uid(dcg)&&saved.dcg===dcg)){
   nonce=saved.nonce;dcg=saved.dcg;resuming=true;
   if(oauthReturn&&/^#\/[a-z-]+(?:\?[^#]*)?$/.test(saved.uiHash||'')){
    history.replaceState(history.state,'',location.pathname+location.search+saved.uiHash);
    ({route,params}=hashParts());code=codeValue(params.get('chaine'));
   }
  }
  if(!nonce){
   if(guest&&!oauthReturn){
    location.replace(invitationHref(params.get('chaine'),params.get('dcg'),params.get('invitation')));
    return null;
   }
   if(code&&canOpenRoute(route)&&route!=='rejoindre'){
    location.replace(portalHref(null));throw Error('Ouvre ce parcours depuis le portail pour conserver ta session Viewer.');
   }
   if(uid(dcg)&&route==='streamer-creation'){location.replace(portalHref(null,'streamer'));return null;}
   if(uid(dcg)||['streamer','streamer-creation'].includes(route)||new URLSearchParams(location.search).has('streamer_oauth'))throw Error('Ouvre ce parcours depuis le portail pour conserver ta session Viewer.');
   return null;
  }
  if(!uid(nonce)||!window.opener||params.getAll('chaine').length>1||params.getAll('portal_bridge').length>1)throw Error('Retourne au portail pour rouvrir ce DCG.');
  let resolvedRouteId=null;
  if(code){
   if(!canOpenRoute(route))throw Error('Destination DCG invalide.');
   resolvedRouteId=await resolveCode(code);
   const supplied=params.get('dcg');
   if((supplied!==null&&supplied.toLowerCase()!==resolvedRouteId)||(resuming&&dcg!==null&&dcg.toLowerCase()!==resolvedRouteId))throw Error('Contexte DCG différent.');
   if(!resuming)dcg=resolvedRouteId;
  }
  if(!(uid(dcg)||dcg===null))throw Error('Retourne au portail pour rouvrir ce DCG.');
  const remember=()=>{
   const scope=routeContext();
   const savedCode=scope.dcgId?scope.dcgCode:null;
   try{sessionStorage.setItem(bridgeKey,JSON.stringify({version:1,site,game,nonce,dcg,code:savedCode,uiHash:safeHash()}));}catch{}
  };
  let current=null,actor=null,stopped=false;const pending=new Map(),listeners=new Set();
  const notify=event=>{for(const fn of listeners)fn(event,current);};
  function ended(){stopped=true;current=null;viewerBridgeReady=false;verifiedRoute=null;verifiedScope=undefined;try{sessionStorage.removeItem(bridgeKey);}catch{}for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Session du portail interrompue.'));}pending.clear();notify('SIGNED_OUT');}
  window.addEventListener('message',e=>{
   if(e.origin!==site||e.source!==window.opener||e.data?.nonce!==nonce)return;
   if(e.data.kind==='dcg-session-ended'){ended();return;}
   if(e.data.kind!=='dcg-session-response')return;const p=pending.get(e.data.request);if(!p)return;
   pending.delete(e.data.request);clearTimeout(p.timer);
   const s=e.data.session;
   if(!s||typeof s.access_token!=='string'||s.access_token.length>16384||!uid(s.user?.id)||!uid(s.session_id)||current&&current.session_id!==s.session_id||actor&&actor!==s.user.id){ended();p.reject(Error('Session du portail modifiée.'));return;}
   current={...s,user:current?.user?.id===s.user.id?current.user:s.user};p.resolve(current);
  });
  function read(){
   if(stopped||!window.opener||window.opener.closed){if(!stopped)ended();return Promise.reject(Error('Rouvre ce DCG depuis le portail.'));}
   const request=crypto.randomUUID();return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(request);current=null;viewerBridgeReady=false;notify('SIGNED_OUT');reject(Error('Portail indisponible.'));},8000);pending.set(request,{resolve,reject,timer});window.opener.postMessage({kind:'dcg-session-request',nonce,dcg,request,action:'read'},site);});
  }
  async function getUser(){
   try{const s=await read();const response=await fetch(project+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+s.access_token},cache:'no-store',credentials:'omit'});
    const user=response.ok?await response.json():null;if(!uid(user?.id)||user.id!==s.user.id||sessionId(s.access_token)!==s.session_id||actor&&actor!==user.id)throw Error('Identité invalide');
    actor=user.id;current={...s,user};viewerBridgeReady=true;return{data:{user},error:null};
   }catch(e){current=null;viewerBridgeReady=false;return{data:{user:null},error:e};}
  }
  const verified=await getUser();if(verified.error)throw verified.error;
  verifiedScope=dcg;
  if(code){verifiedRoute={dcgId:resolvedRouteId,dcgCode:code};rememberCode(resolvedRouteId,code);}
  const display=hashParts();
  display.params.delete('portal_bridge');
  if(code){display.params.delete('dcg');display.params.set('chaine',code);}
  const displayHash='#/'+display.route+(display.params.size?'?'+display.params:'');
  if(display.route&&displayHash!==location.hash)history.replaceState(history.state,'',location.pathname+location.search+displayHash);
  saveRoute=()=>{if(!stopped)remember();};
  saveRoute();window.addEventListener('hashchange',saveRoute);
  const auth={getUser,getSession:async()=>{try{const s=await read();return{data:{session:{...s,user:current?.user||s.user}},error:null};}catch(error){return{data:{session:null},error};}},
   onAuthStateChange:fn=>{listeners.add(fn);queueMicrotask(()=>fn('INITIAL_SESSION',current));return{data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};},
   signOut:async()=>{window.opener.postMessage({kind:'dcg-session-request',nonce,dcg,request:crypto.randomUUID(),action:'signout'},site);ended();return{error:null};}};
  return{auth,accessToken:async()=>{const s=await read();return s.access_token;}};
 }
 window.DCGSession=Object.freeze({href,openGame,openStreamerLogin,resumeStreamerLogin,connectGame,site,game,invitationHref,returnToInvitation,canOpenRoute,routeFilters,rememberCode,saveRoute:()=>saveRoute(),get dcgRoute(){return routeContext();},get viewerBridgeReady(){return viewerBridgeReady;},returnToPortal:(dcg,entry)=>location.assign(portalHref(dcg,entry))});
 // The same canonical portal links also work in the explicit two-origin local fixture.
 if(test&&location.origin===game)document.addEventListener('DOMContentLoaded',()=>{
  const sync=()=>{for(const link of document.querySelectorAll('a[href^="https://deadelustv.pages.dev/#tcg"]'))link.href=site+'/'+new URL(link.href).hash;};
  sync();new MutationObserver(sync).observe(document.body,{childList:true,subtree:true});
 });
})();
