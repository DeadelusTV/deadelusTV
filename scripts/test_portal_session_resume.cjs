'use strict';const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),vm=require('node:vm');const{JSDOM}=require('jsdom');const{page,read,ids,tick}=require('./helpers/portal-dcg-dom.cjs');
const source=read('public/modules/dcg/portal-session.js'),game='https://tcg.yekelle-boulet.workers.dev',site='https://deadelustv.pages.dev';
function gamePage({url=game+'/#/boosters?dcg='+ids.a+'&portal_bridge='+ids.ownerA,saved=null,closed=false,resolveTo=null}={}){
 const dom=new JSDOM('',{url,runScripts:'outside-only'}),w=dom.window;let sid=ids.admin,reads=0;
 const sequence=[],scopes=[];
 w.crypto.randomUUID=crypto.randomUUID;const token=()=>['eyJhbGciOiJOT05FX0ZJQ1RJT05fT05MWSJ9',Buffer.from(JSON.stringify({session_id:sid})).toString('base64url'),'FICTION'].join('.');
 const portal={closed,postMessage(m,origin){assert.equal(origin,site);if(m.action!=='read')return;reads++;sequence.push('broker');scopes.push(m.dcg);queueMicrotask(()=>{const event=new w.MessageEvent('message',{origin:site,data:{kind:'dcg-session-response',nonce:m.nonce,request:m.request,session:{access_token:token(),session_id:sid,expires_at:9999999999,user:{id:ids.shared}}}});Object.defineProperty(event,'source',{value:portal});w.dispatchEvent(event);});}};
 Object.defineProperty(w,'opener',{value:portal});w.fetch=async(u,init)=>{
  if(u==='https://supabase.deadelustv.com/rest/v1/rpc/tcg_dcg_invitation_by_code'){
   assert.ok(resolveTo);assert.equal(JSON.parse(init.body).p_code,'k7m2p4');
   assert.equal(init.redirect,'error');sequence.push('resolve');return{ok:true,json:async()=>({dcg_id:resolveTo})};
  }
  sequence.push('auth');assert.equal(u,'https://supabase.deadelustv.com/auth/v1/user');assert.equal(init.headers.Authorization,'Bearer '+token());return{ok:true,json:async()=>({id:ids.shared,user_metadata:{preferred_username:'Viewer fictif'}})};};
 if(saved)w.sessionStorage.setItem('dcg:portal-window-binding',saved);w.eval(source);
 return{w,dom,sequence,scopes,get reads(){return reads;},binding:()=>w.sessionStorage.getItem('dcg:portal-window-binding'),changeSession(){sid=ids.ownerB;},close(){dom.window.close();}};
}
test('game navigation then F5 restores only a portal binding, without persisting either token',async()=>{
 const first=gamePage();let saved;try{const b=await first.w.DCGSession.connectGame();assert.equal((await b.auth.getUser()).data.user.id,ids.shared);first.w.history.replaceState(null,'','#/catalogue?dcg='+ids.a+'&collection='+ids.b);first.w.dispatchEvent(new first.w.HashChangeEvent('hashchange'));saved=first.binding();assert.doesNotMatch(saved,/access_token|refresh_token|FICTION|eyJ/);assert.match(saved,/catalogue/);}finally{first.close();}
 const reload=gamePage({url:game+'/#/catalogue?dcg='+ids.a+'&collection='+ids.b,saved});try{const b=await reload.w.DCGSession.connectGame();assert.equal((await b.auth.getSession()).data.session.user.id,ids.shared);assert.ok(reload.reads>=2);}finally{reload.close();}
});
test('Twitch callback returns to the persistent draft route with the same verified Viewer session',async()=>{
 const first=gamePage({url:game+'/#/streamer-creation?dcg='+ids.a+'&portal_bridge='+ids.ownerA});let saved;try{await first.w.DCGSession.connectGame();saved=first.binding();}finally{first.close();}
 const callback=gamePage({url:game+'/?streamer_oauth=return#/streamer-creation',saved});try{const b=await callback.w.DCGSession.connectGame();assert.equal(new URLSearchParams(callback.w.location.hash.split('?')[1]).get('dcg'),ids.a);assert.equal((await b.auth.getSession()).data.session.session_id,ids.admin);assert.doesNotMatch(callback.w.location.href,/access_token|refresh_token|code=/);}finally{callback.close();}
});
test('session change or lost portal refuses reuse and clears the game binding',async()=>{
 const s=gamePage();try{const b=await s.w.DCGSession.connectGame();s.changeSession();const r=await b.auth.getSession();assert.ok(r.error);assert.equal(r.data.session,null);assert.equal(s.binding(),null);}finally{s.close();}
 const s2=gamePage({closed:true});try{await assert.rejects(s2.w.DCGSession.connectGame(),/portail/);}finally{s2.close();}
});
test('portal F5 rebinds only a previously approved direct child and same Auth session',async()=>{
 const nonce=ids.ownerA,child={messages:[],postMessage(value,origin){this.messages.push({value,origin});}};
 const saved=JSON.stringify([{nonce,dcg:ids.a,actor:ids.shared,session_id:ids.admin}]);
 const dom=new JSDOM('',{url:site,runScripts:'outside-only'}),w=dom.window;const token=['e30',Buffer.from(JSON.stringify({session_id:ids.admin})).toString('base64url'),'FICTION'].join('.');
 const client={auth:{getSession:async()=>({data:{session:{access_token:token,user:{id:ids.shared}}}}),getUser:async()=>({data:{user:{id:ids.shared}}})}};
 w.DEADELUSTV_AUTH={getClient:async()=>client};w.sessionStorage.setItem('dcg:portal-approved-windows',saved);w.eval(source);
 function send(target){const e=new w.MessageEvent('message',{origin:game,data:{kind:'dcg-session-request',nonce,dcg:ids.a,request:crypto.randomUUID(),action:'read'}});Object.defineProperty(e,'source',{value:target});w.dispatchEvent(e);}
 try{child.messages=[];child.opener={};send(child);await tick();assert.equal(child.messages.length,0);child.opener=w;send(child);await tick();assert.equal(child.messages.length,1);assert.equal(child.messages[0].value.session.session_id,ids.admin);}finally{w.close();}
});


test('short scoped URL resolves the real DCG before broker exchange, then reloads without a visible UUID or nonce',async()=>{
 const first=gamePage({url:game+'/#/boosters?chaine=k7m2p4&portal_bridge='+ids.ownerA,resolveTo:ids.a});
 let saved;
 try{
  assert.equal(first.w.DCGSession.dcgRoute.dcgId,null);
  await first.w.DCGSession.connectGame();
  assert.deepEqual(first.sequence,['resolve','broker','auth']);
  assert.deepEqual(first.scopes,[ids.a]);
  assert.equal(first.w.DCGSession.dcgRoute.dcgId,ids.a);
  assert.equal(first.w.location.hash,'#/boosters?chaine=k7m2p4');
  saved=first.binding();
  assert.doesNotMatch(saved,/access_token|refresh_token|FICTION|eyJ/);
 }finally{first.close();}
 const reload=gamePage({url:game+'/#/boosters?chaine=k7m2p4',saved,resolveTo:ids.a});
 try{
  await reload.w.DCGSession.connectGame();
  assert.deepEqual(reload.scopes,[ids.a]);
  assert.equal(reload.w.DCGSession.dcgRoute.dcgCode,'k7m2p4');
 }finally{reload.close();}
 const mismatch=gamePage({url:game+'/#/boosters?chaine=k7m2p4',saved,resolveTo:ids.b});
 try{
  await assert.rejects(mismatch.w.DCGSession.connectGame(),/Contexte DCG différent/);
  assert.deepEqual(mismatch.sequence,['resolve']);
  assert.equal(mismatch.w.DCGSession.dcgRoute.dcgId,null);
 }finally{mismatch.close();}
});

test('global Streamer bridge retains its null authorization scope across a short draft URL and Twitch callback',async()=>{
 const first=gamePage({url:game+'/#/streamer?portal_bridge='+ids.ownerA});
 let saved;
 try{
  await first.w.DCGSession.connectGame();
  first.w.DCGSession.rememberCode(ids.a,'k7m2p4');
  first.w.history.replaceState(null,'','#/streamer-creation?chaine=k7m2p4');
  first.w.dispatchEvent(new first.w.HashChangeEvent('hashchange'));
  assert.equal(first.w.DCGSession.dcgRoute.dcgId,ids.a);
  assert.deepEqual(first.scopes,[null]);
  saved=first.binding();
 }finally{first.close();}
 const callback=gamePage({url:game+'/?streamer_oauth=return#/streamer-creation',saved,resolveTo:ids.a});
 try{
  await callback.w.DCGSession.connectGame();
  assert.deepEqual(callback.scopes,[null]);
  assert.equal(callback.w.DCGSession.dcgRoute.dcgId,ids.a);
  assert.equal(callback.w.location.hash,'#/streamer-creation?chaine=k7m2p4');
 }finally{callback.close();}
});


test('route filters survive the fixed portal round-trip with the short DCG code',async()=>{
 const {runInNewContext}=require('node:vm');
 const cases=[
  ['catalogue',{collection:ids.b,possession:'owned'}],['constellation',{collection:ids.b,possession:'owned'}],
  ['catalogue',{collection:'Mon DCG · Clips'}],['constellation',{collection:'L’Équipe été',possession:'owned'}],
  ['constellation',{carte:ids.ownerB}],['catalogue',{collection:ids.b,carte:ids.ownerB}],
  ['constellation',{collection:'Le Crew',carte:ids.ownerB,possession:'owned'}],['profil',{carte:'viewer'}],
  ['communes',{booster:ids.b}],
  ['marche',{enchere:ids.b}],['echanges',{offre:ids.b}],['actualites',{id:ids.b}],
  ['streamer-cartes',{personal:'1'}],['laboratoire',{tab:'skins'}],['mes-cartes',{tab:'skins'}]
 ];
 for(const [route,fields] of cases){
  const query=new URLSearchParams({chaine:'k7m2p4',...fields,access_token:'FICTION',ignored:'value'});
  const location=new URL(game+'/#/'+route+'?'+query), w={};
  let destination;
  location.replace=url=>{destination=url;};
  runInNewContext(source,{URL,URLSearchParams,window:w,location});
  const clean=w.DCGSession.routeFilters(route,query);
  assert.deepEqual(Object.fromEntries(clean),fields);
  const href=new URL(w.DCGSession.href(ids.a,route,{dcgCode:'k7m2p4',...Object.fromEntries(query)}));
  assert.deepEqual(Object.fromEntries(new URLSearchParams(href.hash.split('?')[1])),{chaine:'k7m2p4',...fields});
  await assert.rejects(w.DCGSession.connectGame(),/portail/);
  assert.equal(destination,site+'/#tcg/ouvrir/k7m2p4/'+route+'/'+Object.entries(fields).flat().map(encodeURIComponent).join('/'));
 }
 const d=gamePage();
 try{
  const invalid=new URLSearchParams([['enchere',ids.a],['enchere',ids.b],['offre',ids.b]]);
  assert.equal(d.w.DCGSession.routeFilters('marche',invalid).size,0);
  assert.equal(d.w.DCGSession.routeFilters('laboratoire',{tab:'offre'}).size,0);
  for(const route of ['constellation','catalogue']){
   const repeated=new URLSearchParams([['collection','Le Crew'],['carte',ids.a],['carte',ids.b]]);
   assert.deepEqual([...d.w.DCGSession.routeFilters(route,repeated)],[['collection','Le Crew']]);
   assert.equal(d.w.DCGSession.routeFilters(route,{carte:'viewer'}).size,0);
  }
 }finally{d.close();}
});

test('a deep-link filter is retained in the verified binding and recovers after OAuth',async()=>{
 const url=game+'/#/echanges?chaine=k7m2p4&offre='+ids.b+'&portal_bridge='+ids.ownerA;
 const first=gamePage({url,resolveTo:ids.a});
 let saved;
 try{
  await first.w.DCGSession.connectGame();
  first.w.history.replaceState(null,'','#/marche?chaine=k7m2p4&enchere='+ids.b+'&ignored=value');
  first.w.DCGSession.saveRoute();
  saved=first.binding();
  assert.equal(JSON.parse(saved).uiHash,'#/marche?chaine=k7m2p4&enchere='+ids.b);
 }finally{first.close();}
 const resumed=gamePage({url:game+'/?streamer_oauth=return#/streamer-creation',saved,resolveTo:ids.a});
 try{
  await resumed.w.DCGSession.connectGame();
  assert.equal(resumed.w.location.hash,'#/marche?chaine=k7m2p4&enchere='+ids.b);
  assert.deepEqual(resumed.scopes,[ids.a]);
 }finally{resumed.close();}
});

test('signed-out fallback sends a short invitation to the portal without a bridge',async()=>{
 const s=page({hash:'#phasmophobia',user:null});
 try{
  await s.w.DCGSession.openGame(null,'rejoindre',{dcgCode:'k7m2p4'});
  assert.equal(s.w.location.href,site+'/#tcg/rejoindre/k7m2p4');
  assert.equal(s.frames.length,0);
  assert.equal(s.windows.length,0);
  assert.equal(s.w.sessionStorage.getItem('dcg:portal-approved-windows'),null);
  assert.ok(!s.calls.some(call=>call.name==='tcg_dcg_join_by_code'));
 }finally{s.close();}
});

test('old Worker invitations replace the current page with the corresponding portal invitation',async()=>{
 for(const [query,target] of [
  ['chaine=k7m2p4','tcg/rejoindre/k7m2p4'],
  ['dcg='+ids.a+'&invitation='+ids.ownerA,'tcg/rejoindre/'+ids.a+'/'+ids.ownerA],
  ['chaine=11001','tcg/rejoindre/chaine/11001'],
  ['chaine=k7m2p4&chaine=n4z8q2',null]
 ]){
  const redirects=[],window={};
  const location={hash:'#/rejoindre?'+query,search:'',origin:game,hostname:new URL(game).hostname,
   replace(href){redirects.push(href);}};
  vm.runInNewContext(source,{URL,URLSearchParams,window,location,sessionStorage:{getItem:()=>null}});
  assert.equal(await window.DCGSession.connectGame(),null);
  assert.deepEqual(redirects,target?[site+'/#'+target]:[]);
 }
});

test('verified profile bridge keeps the one-time card editor destination',async()=>{
 const first=gamePage({url:game+'/#/profil?chaine=k7m2p4&carte=viewer&portal_bridge='+ids.ownerA,resolveTo:ids.a});
 try{
  await first.w.DCGSession.connectGame();
  assert.equal(first.w.location.hash,'#/profil?chaine=k7m2p4&carte=viewer');
  assert.equal(JSON.parse(first.binding()).uiHash,'#/profil?chaine=k7m2p4&carte=viewer');
  assert.deepEqual(first.scopes,[ids.a]);
 }finally{first.close();}
});

function renewal(t,mode,route='laboratoire&tab=skins'){
 const path='/dcg-session#binding='+ids.ownerA+'&dcg='+ids.a+'&route='+route;
 const dom=new JSDOM(read('public/dcg-session.html'),{url:site+path,runScripts:'outside-only'});
 const w=dom.window;t.after(()=>w.close());
 const b={tab:ids.ownerA,actor:ids.shared,sid:ids.admin,dcg:ids.a,code:'k7m2p4'};
 w.sessionStorage.setItem('dcg:game-tab',JSON.stringify(b));
 let n=0,calls=0;
 const submissions=[];
 w.HTMLFormElement.prototype.submit=function(){
  const data=new w.FormData();
  const event=new w.Event('formdata');
  Object.defineProperty(event,'formData',{value:data});
  this.dispatchEvent(event);
  submissions.push({url:this.action,fields:Object.fromEntries(data),target:this.target});
 };
 const session=()=>{
  const uid=mode==='account'?ids.onlyA:ids.shared;
  const session_id=mode==='sid'?ids.ownerB:ids.admin;
  const exp=Math.floor(Date.now()/1000)+(n?3600:30);
  const access_token='e30.'+Buffer.from(JSON.stringify({session_id,exp,sub:uid})).toString('base64url')+'.fixture';
  return {user:{id:uid},expires_at:exp,access_token,refresh_token:'portal-only'};
 };
 const auth={
  async getSession(){return {data:{session:mode==='signed-out'?null:session()}};},
  async refreshSession(){n++;return {data:{session:session()}};},
  async getUser(){
   calls++;
   if(mode==='late')w.sessionStorage.removeItem('dcg:game-tab');
   if(mode==='revoked')return {error:{status:401}};
   if(mode==='outage'&&calls===1)return {error:{status:503}};
   return {data:{user:{id:ids.shared}}};
  }
 };
 w.supabase={createClient:()=>({auth})};
 w.eval(source);
 return {w,submissions,get rotations(){return n;}};
}
test('le retour après interruption conserve le nom de collection dans un seul segment',async t=>{
 const p=renewal(t,'signed-out','constellation&collection=Le+Crew&possession=owned');
 await tick();
 assert.equal(p.submissions.length,0);
 assert.equal(p.w.document.querySelector('a').hash,'#tcg/ouvrir/k7m2p4/constellation/collection/Le%20Crew/possession/owned');
});
test('une reprise de fiche conserve le modèle et le nom de collection après interruption',async t=>{
 const p=renewal(t,'signed-out','constellation&collection=Le+Crew&carte='+ids.ownerB);
 await tick();
 assert.equal(p.submissions.length,0);
 assert.equal(p.w.document.querySelector('a').hash,'#tcg/ouvrir/k7m2p4/constellation/collection/Le%20Crew/carte/'+ids.ownerB);
});
test('reprise en page principale, filtre tab distinct de la liaison et POST limité au jeu',async t=>{
 const p=renewal(t,'ok');await tick();
 assert.equal(p.rotations,1);
 assert.equal(p.submissions.length,1);
 const {fields,url,target}=p.submissions[0];
 assert.equal(url,game+'/api/dcg/session');
 assert.equal(target,'_self');assert.equal(fields.tab,ids.ownerA);assert.equal(fields.dcg,ids.a);
 assert.deepEqual(Object.keys(fields).sort(),['access','code','dcg','tab']);
 assert.doesNotMatch(JSON.stringify([p.w.sessionStorage,p.w.location.href,p.w.document.body.innerHTML]),/fixture|portal-only/);
});
for(const mode of ['signed-out','late','account','sid','revoked']){
 test('reprise interdite après '+mode,async t=>{
  const p=renewal(t,mode);await tick();
  assert.equal(p.submissions.length,0);
  assert.equal(p.w.document.querySelector('button').hidden,true);
  assert.equal(p.w.document.querySelector('a').hash,'#tcg/ouvrir/k7m2p4/laboratoire/tab/skins');
  assert.match(p.w.document.body.textContent,/Reconnecte/);
 });
}
test('erreur temporaire côté portail, un retour en ligne suffit sans répéter la rotation',async t=>{
 const p=renewal(t,'outage');await tick();
 assert.equal(p.submissions.length,0);
 assert.equal(p.w.document.querySelector('button').hidden,false);
 p.w.dispatchEvent(new p.w.Event('online'));p.w.dispatchEvent(new p.w.Event('online'));await tick();
 assert.equal(p.submissions.length,1);assert.equal(p.rotations,1);
});

function opening(t,options={}){
 const dom=new JSDOM(read('public/dcg-session.html'),{
  url:site+'/dcg-session#open='+ids.ownerA+(options.extra||''),referrer:options.foreignSite?'https://example.invalid/':game+'/',runScripts:'outside-only',
  virtualConsole:new (require('jsdom').VirtualConsole)()
 });
 const w=dom.window;t.after(()=>w.close());
 const state={w,actor:ids.shared,sid:ids.admin,posted:[],reads:0,items:[
  {dcg_id:ids.a,display_name:'Alpha <img>',membership:'owner'},
  {dcg_id:ids.b,display_name:'Beta',membership:options.single?'invited':'active'}
 ]};
 const session=()=>({user:{id:state.actor},expires_at:Math.floor(Date.now()/1000)+3600,
  access_token:'e30.'+Buffer.from(JSON.stringify({sub:state.actor,session_id:state.sid})).toString('base64url')+'.fixture',
  refresh_token:'portal-only'});
 if(!options.guest)w.localStorage.setItem('sb-supabase-auth-token',JSON.stringify(session()));
 w.supabase={createClient:()=>({auth:{
  getSession:async()=>({data:{session:session()}}),
  getUser:async()=>options.revoked?{error:{status:401}}:{data:{user:{id:state.actor}}}
 }})};
 w.fetch=async (url,init)=>{
  assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
  assert.equal(init.headers.Authorization,'Bearer '+session().access_token);
  if(url.endsWith('/tcg_my_dcg_spaces')){
   state.reads++;
   if(options.outage&&state.reads===1)return new Response(null,{status:503});
   return Response.json({actor_id:options.foreign?ids.onlyA:state.actor,items:state.items});
  }
  assert.ok(url.endsWith('/tcg_dcg_route_codes'));
  const [dcg_id]=JSON.parse(init.body).p_dcg_ids;
  if(options.late)state.sid=ids.ownerB;
  return Response.json([{dcg_id,code:dcg_id===ids.a?'k7m2p4':'n4z8q2'}]);
 };
 w.HTMLFormElement.prototype.submit=function(){
  const data=new w.FormData(),event=new w.Event('formdata');
  Object.defineProperty(event,'formData',{value:data});this.dispatchEvent(event);
  state.posted.push({url:this.action,fields:Object.fromEntries(data)});
 };
 w.eval(source);
 return state;
}
test('adresse générique, seul le DCG actif ou propriétaire est ouvert par POST',async t=>{
 const p=opening(t,{single:true});await tick();
 assert.equal(p.posted.length,1);
 const [{url,fields}]=p.posted;
 assert.equal(url,game+'/api/dcg/session');assert.equal(fields.tab,ids.ownerA);
 assert.equal(fields.dcg,ids.a);assert.equal(fields.code,'k7m2p4');
 assert.deepEqual(Object.keys(fields).sort(),['access','code','dcg','tab']);
 assert.doesNotMatch(JSON.stringify([p.w.sessionStorage,p.w.location.href,p.w.document.body.innerHTML]),/fixture|portal-only/);
});
test('adresse générique, deux DCG, noms en texte et double clic sans double ouverture',async t=>{
 const p=opening(t);await tick();
 const list=p.w.document.querySelector('#spaces');
 assert.equal(list.querySelector('img'),null);assert.equal(list.childElementCount,2);
 const second=list.lastElementChild;second.click();second.click();await tick();
 assert.equal(p.reads,2);assert.equal(p.posted.length,1);assert.equal(p.posted[0].fields.dcg,ids.b);
});
for(const mode of ['guest','foreign','foreignSite','revoked','late','extra','withdrawn','actor','sid','storage','none']){
 test('adresse générique, aucun envoi si '+mode,async t=>{
  const p=opening(t,{[mode]:true,extra:mode==='extra'?'&dcg='+ids.b:'',single:mode==='late'});
  if(mode==='none')p.items=[];
  await tick();
  const button=p.w.document.querySelector('#spaces button');
  if(mode==='withdrawn')p.items.shift();
  if(mode==='actor')p.actor=ids.onlyA;
  if(mode==='sid')p.sid=ids.ownerB;
  if(mode==='storage')p.w.dispatchEvent(new p.w.StorageEvent('storage',{key:'sb-supabase-auth-token',newValue:null}));
  if(['withdrawn','actor','sid','storage'].includes(mode)){assert.ok(button);button.click();await tick();}
  assert.equal(p.posted.length,0);assert.equal(p.w.sessionStorage.getItem('dcg:game-tab'),null);
  if(mode==='foreignSite')assert.equal(p.reads,0);
  assert.equal(p.w.document.querySelector('#spaces').hidden,true);
 });
}
test('adresse générique, le retour en ligne relance seulement le contrôle temporairement indisponible',async t=>{
 const p=opening(t,{outage:true,single:true});await tick();
 assert.equal(p.posted.length,0);assert.equal(p.w.document.querySelector('button').hidden,false);
 p.w.dispatchEvent(new p.w.Event('online'));p.w.dispatchEvent(new p.w.Event('online'));await tick();
 assert.equal(p.reads,2);assert.equal(p.posted.length,1);
});
