'use strict';const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');const{page,read,ids,tick,until}=require('./helpers/portal-dcg-dom.cjs');
test('retour sur Mes DCG : un stock par communauté et une XP générale, quel que soit le premier signal',async()=>{
 const s=page();
 try{
  let now=0;
  Object.defineProperty(s.w.performance,'now',{value:()=>now});
  const focus=()=>s.w.dispatchEvent(new s.w.Event('focus'));
  const visible=()=>s.d.dispatchEvent(new s.w.Event('visibilitychange'));
  const stocks=()=>s.calls.filter(c=>c.args?.p_rpc==='tcg_my_boosters').map(c=>c.args.p_dcg_id).sort();
  const xp=()=>s.calls.filter(c=>c.args?.p_action==='general_xp').length;
  await until(()=>stocks().length===2&&xp()===1);
  await tick();
  for(const [first,second] of [[visible,focus],[focus,visible]]){
   s.calls.length=0;
   first();await tick();
   assert.deepEqual(stocks(),[ids.a,ids.b]);assert.equal(xp(),1);
   now+=85;second();await tick();
   assert.deepEqual(stocks(),[ids.a,ids.b]);assert.equal(xp(),1);
   now+=500;
  }
  // Une perte de focus réelle permet un nouveau retour même très rapproché.
  s.w.dispatchEvent(new s.w.Event('blur'));
  focus();await tick();
  s.w.dispatchEvent(new s.w.Event('blur'));
  focus();await tick();
  assert.equal(stocks().length,6);assert.equal(xp(),3);
  assert.deepEqual(s.errors,[]);
 }finally{s.close();}
});
test('les minuteries des compteurs respectent une page masquée, puis reprennent et se détachent',async()=>{
 const s=page({hash:'#phasmophobia'});
 try{
  let now=0,hidden=false,next=0;
  const timers=new Map();
  Object.defineProperty(s.w.performance,'now',{value:()=>now});
  Object.defineProperty(s.d,'hidden',{get:()=>hidden});
  s.w.setInterval=(callback,delay)=>{assert.equal(delay,60000);timers.set(++next,callback);return next;};
  s.w.clearInterval=id=>timers.delete(id);
  const visibility=flag=>{hidden=flag;s.d.dispatchEvent(new s.w.Event('visibilitychange'));};
  const minute=()=>{now+=60000;for(const tick of timers.values())tick();};
  let reads=0;
  const stop=s.w.DCGPortal.watchVisibleCounter(()=>true,()=>{reads++;},()=>assert.fail('compteur encore actif'));
  minute();assert.equal(reads,1);
  visibility(true);
  for(let i=0;i<15;i++)minute();
  s.w.dispatchEvent(new s.w.Event('focus'));
  assert.equal(reads,1);
  visibility(false);s.w.dispatchEvent(new s.w.Event('focus'));
  assert.equal(reads,2);
  visibility(true);visibility(false);
  assert.equal(reads,3);
  minute();assert.equal(reads,4);
  stop();assert.equal(timers.size,0);
  minute();visibility(true);visibility(false);s.w.dispatchEvent(new s.w.Event('focus'));
  assert.equal(reads,4);
 }finally{s.close();}
});
test('une nouvelle tentative XP explicite n’attend pas la fin de la reprise',async()=>{
 let fail=false;
 const s=page({hash:'#tcg/mon-compte',rpc:(name,args,normal)=>
  fail&&args.p_action==='general_xp'?{data:null,error:{message:'Indisponible'}}:normal(name,args)});
 try{
  const level=()=>s.d.querySelector('[data-general-xp] .dcg-xp__number')?.textContent;
  await until(()=>level()==='2');
  Object.defineProperty(s.w.performance,'now',{value:()=>500});
  s.calls.length=0;fail=true;
  s.d.dispatchEvent(new s.w.Event('visibilitychange'));
  const retry=()=>s.d.querySelector('[data-general-xp-details] [data-xp-retry]');
  await until(retry);
  fail=false;
  retry().click();
  await until(()=>level()==='2');
  assert.equal(retry(),null);
  assert.equal(s.calls.filter(c=>c.args?.p_action==='general_xp').length,2);
  assert.deepEqual(s.errors,[]);
 }finally{s.close();}
});
test('un gain confirmé pendant la reprise relit le solde et le stock immédiatement',async()=>{
 let credited=false;
 const s=page({rpc:async(name,args,normal)=>{
  const reply=await normal(name,args);
  if(credited&&args.p_rpc==='tcg_my_boosters'&&args.p_dcg_id===ids.a){
   reply.data.data.available=8;
   reply.data.data.shop.dust.balance=235;
  }
  return reply;
 }});
 try{
  const value=(space,kind)=>s.d.querySelector('[data-dcg="'+space+'"] [data-portal-stock="'+kind+'"]')?.textContent;
  await until(()=>value(ids.a,'booster')==='7');
  Object.defineProperty(s.w.performance,'now',{value:()=>1000});
  s.w.dispatchEvent(new s.w.Event('focus'));await tick();
  credited=true;
  s.w.dispatchEvent(new s.w.CustomEvent('tcg:daily-pass-change',{detail:{gains:[{broadcaster_id:'11001',kind:'dust',amount:35}]}}));
  await until(()=>value(ids.a,'alkahest')==='235');
  assert.equal(value(ids.a,'booster'),'8');
  assert.equal(value(ids.b,'alkahest'),'300');
  assert.equal(value(ids.b,'booster'),'9');
  assert.deepEqual(s.errors,[]);
 }finally{s.close();}
});
test('le regroupement des signaux ne passe pas au compte suivant ni à la vue profil',async()=>{
 const s=page();
 try{
  const xp=()=>s.calls.filter(c=>c.args?.p_action==='general_xp').length;
  const stocks=()=>s.calls.filter(c=>c.args?.p_rpc==='tcg_my_boosters').map(c=>c.args.p_dcg_id);
  await until(()=>stocks().length===2&&xp()===1);
  Object.defineProperty(s.w.performance,'now',{value:()=>500});
  s.w.dispatchEvent(new s.w.Event('focus'));await tick();
  await s.auth(ids.onlyA);await tick();
  s.calls.length=0;
  s.d.dispatchEvent(new s.w.Event('visibilitychange'));await tick();
  assert.deepEqual(stocks(),[ids.a]);assert.equal(xp(),1);
  await s.go('#tcg/mon-compte');
  await until(()=>s.d.querySelector('.portal-profile-xp .dcg-xp'));
  s.calls.length=0;
  s.d.dispatchEvent(new s.w.Event('visibilitychange'));
  s.w.dispatchEvent(new s.w.Event('focus'));await tick();
  assert.deepEqual(stocks(),[]);assert.equal(xp(),1);
  await s.auth(null);
  s.calls.length=0;
  s.d.dispatchEvent(new s.w.Event('visibilitychange'));
  s.w.dispatchEvent(new s.w.Event('focus'));await tick();
  assert.deepEqual(stocks(),[]);assert.equal(xp(),0);
  assert.deepEqual(s.errors,[]);
 }finally{s.close();}
});
test('Mes DCG remplace les lecteurs de stock si les adhésions changent au retour',async()=>{
 let active=ids.a;
 const s=page({rpc:async(name,args,normal)=>{
  const reply=await normal(name,args);
  if(name==='tcg_portal'&&args.p_action==='memberships'){
   const data=reply.data.data;
   data.items=data.items.filter(x=>x.dcg_id===active);
  }
  return reply;
 }});
 try{
  const stock=id=>s.d.querySelector('[data-dcg="'+id+'"] [data-portal-stock="booster"]');
  await until(()=>stock(ids.a)?.textContent==='7');
  assert.equal(stock(ids.b),null);
  active=ids.b;s.w.dispatchEvent(new s.w.Event('focus'));
  await until(()=>stock(ids.b)?.textContent==='9');
  assert.equal(stock(ids.a),null);
  assert.equal(s.d.querySelector('[data-dcg="'+ids.b+'"] [data-portal-stock="alkahest"]').textContent,'300');
 }finally{s.close();}
});
test('lectures simultanées de Mes DCG : une identité, une réponse contrôlée par opération et par DCG',async()=>{
 const s=page({hash:'#phasmophobia'});
 try{
  const c=await s.w.DCGPortal.client(),other=await s.w.DCGPortal.client();
  let count=0,release;
  const verify=s.raw.auth.getUser;
  s.raw.auth.getUser=()=>{count++;return new Promise(resolve=>{release=()=>resolve(verify())});};
  const loading=Promise.all([c.scoped(ids.a,'tcg_my_boosters'),other.scoped(ids.b,'tcg_my_boosters'),
   c.scoped(ids.b,'tcg_my_xp'),other.portal('live',{dcg_id:ids.a})]);
  await tick();assert.equal(count,1);release();
  const [a,b,xp,live]=await loading;
  assert.equal(a.data.shop.dust.balance,200);
  assert.equal(b.data.shop.dust.balance,300);
  assert.equal(xp.data.broadcaster_id,'22002');
  assert.equal(live.dcg_id,ids.a);
  assert.equal(s.calls.filter(c=>c.name==='tcg_dcg_rpc').length,3);
  const next=c.scoped(ids.a,'tcg_my_xp');
  await tick();assert.equal(count,2);release();await next;
 }finally{s.close();}
});
test('les lectures simultanées refusées se débloquent et une écriture vérifie sa propre identité',async()=>{
 const s=page({hash:'#phasmophobia'});
 try{
  const c=await s.w.DCGPortal.client(),verify=s.raw.auth.getUser;
  let reject,checks=0;
  s.raw.auth.getUser=()=>++checks===1?new Promise((_,fail)=>{reject=fail}):verify();
  const first=Promise.allSettled([c.scoped(ids.a,'tcg_my_xp'),c.scoped(ids.b,'tcg_my_boosters')]);
  await tick();assert.equal(checks,1);
  await c.portal('listing',{dcg_id:ids.a,listed:false});assert.equal(checks,2);
  reject(Error('indisponible'));
  assert.ok((await first).every(r=>r.status==='rejected'));
  assert.ok(!s.calls.some(x=>x.name==='tcg_dcg_rpc'));
  assert.equal((await c.scoped(ids.b,'tcg_my_boosters')).data.available,9);
  assert.equal(checks,3);
 }finally{s.close();}
});
test('une nouvelle session ne rejoint pas une vérification encore en cours',async()=>{
 const s=page({hash:'#phasmophobia'});
 try{
  const c=await s.w.DCGPortal.client(),verify=s.raw.auth.getUser;
  let release,checks=0;
  s.raw.auth.getUser=()=>++checks===1?new Promise(resolve=>{release=()=>resolve(verify())}):verify();
  const previous=c.scoped(ids.a,'tcg_my_xp');
  await tick();s.setToken('FICTITIOUS_RENEWED');
  const current=c.scoped(ids.b,'tcg_my_xp');
  await tick();assert.equal(checks,2);release();
  await assert.rejects(previous,/session/);
  assert.equal((await current).data.broadcaster_id,'22002');
  assert.ok(!s.calls.some(x=>x.args?.p_dcg_id===ids.a));
  await assert.rejects(c.memberships(ids.onlyA),/Compte/);
 }finally{s.close();}
});
test('adhésions identiques en cours uniquement, puis relecture après changement et après résolution',async()=>{
 let release,count=0;
 const s=page({hash:'#phasmophobia',rpc:(name,args,normal)=>{
  if(args.p_action==='memberships'&&++count===1)return new Promise(resolve=>{release=()=>resolve(normal(name,args))});
  return normal(name,args);
 }});
 try{
  const c=await s.w.DCGPortal.client(),other=await s.w.DCGPortal.client();
  const list=c.memberships(ids.shared);
  await until(()=>release);
  const same=other.portal('memberships');await tick();assert.equal(count,1);
  s.w.dispatchEvent(new s.w.Event('tcg:directory-change'));
  const fresh=other.portal('memberships');await tick();assert.equal(count,2);
  release();assert.equal((await list).length,2);assert.equal((await same).items.length,2);
  assert.equal((await fresh).items.length,2);
  await c.memberships();assert.equal(count,3);
 }finally{s.close();}
});
test('le premier niveau général réutilise le DCG affiché puis vérifie de nouveau les adhésions',async()=>{
 const s=page({hash:'#phasmophobia'});
 try{
  const c=await s.w.DCGPortal.client({initialXP:{owner:ids.shared,dcg:ids.b}});
  assert.equal((await c.rpc('dcg_my_xp')).data.level,2);
  assert.equal(s.calls.filter(x=>x.args.p_action==='memberships').length,0);
  assert.equal((await c.rpc('dcg_my_xp')).data.level,2);
  assert.equal(s.calls.filter(x=>x.args.p_action==='memberships').length,1);
  assert.deepEqual(s.calls.filter(x=>x.args.p_action==='general_xp').map(x=>x.args.p_payload.dcg_id),[ids.b,ids.a]);
  const wrong=await s.w.DCGPortal.client({initialXP:{owner:ids.ownerB,dcg:ids.b}});
  assert.ok((await wrong.rpc('dcg_my_xp')).error);
  assert.equal(s.calls.filter(x=>x.args.p_action==='general_xp').length,2);
 }finally{s.close();}
});
test('portal client rejects foreign actor or DCG and never reads a historical table',async()=>{for(const foreign of ['actor','dcg']){const s=page({user:ids.onlyA,rpc:async(n,a,normal)=>{const r=await normal(n,a);if(n==='tcg_dcg_rpc')r.data[foreign==='actor'?'actor_id':'dcg_id']=foreign==='actor'?ids.ownerB:ids.b;return r;}});try{const c=await s.w.DCGPortal.client();await assert.rejects(c.scoped(ids.a,'tcg_my_boosters'));const r=await c.rpc('tcg_inventory_groups');assert.ok(r.error);assert.equal(s.calls.some(x=>x.name==='tcg_inventory_groups'),false);}finally{s.close();}}});
test('a response arriving after token or account change is discarded',async()=>{let release;const s=page({hash:'#phasmophobia',rpc:(n,a,normal)=>n==='tcg_dcg_rpc'?new Promise(r=>release=()=>normal(n,a).then(r)):normal(n,a)});try{const c=await s.w.DCGPortal.client(),r=c.scoped(ids.a,'tcg_my_boosters');await until(()=>release);s.setToken('NEW_FICTITIOUS_TOKEN');release();await assert.rejects(r,/session/);}finally{s.close();}});
test('the site Pass uses only its dedicated VPS function and the verified session',async()=>{
 const s=page({hash:'#phasmophobia'});
 try{
  const client=await s.w.DCGPortal.client(),calls=[];
  const {access_token:token}=(await s.raw.auth.getSession()).data.session;
  const actions=[{}, {action:'claim',visit_id:ids.b}, {action:'verify_follow'}, {action:'ack_auto',notice_ids:[1]}, {}];
  const responses=[{status:'recorded',step:1,gains:[]},{status:'recorded',gains:[]},
   {ok:true,checked_count:1},{status:'acknowledged',count:1},{status:'not_registered',gains:[]}];
  let reply;
  s.raw.functions.invoke=async(name,options)=>{calls.push(JSON.parse(JSON.stringify({name,...options})));return reply;};
  for(const [index,body] of actions.entries()){
   reply={data:responses[index],error:null};
   assert.equal(await client.functions.invoke('tcg-daily-pass',index===0?undefined:{body}),reply);
  }
  assert.deepEqual(calls,actions.map(body=>({name:'tcg-daily-pass',body,headers:{Authorization:'Bearer '+token}})));
  assert.ok(!s.calls.some(c=>['tcg-dcg-portal','tcg_portal','tcg_record_site_daily_pass'].includes(c.name)));

  const denied={context:{status:503}};
  reply={data:null,error:denied};
  assert.equal((await client.functions.invoke('tcg-daily-pass')).error,denied);
  assert.match((await client.functions.invoke('tcg-dcg-portal')).error.message,/Transport/);
  assert.equal(calls.length,actions.length+1);

  s.raw.functions.invoke=async()=>{s.setToken('NEW_FICTITIOUS_TOKEN');return {data:responses[0],error:null};};
  const stale=await client.functions.invoke('tcg-daily-pass');
  assert.equal(stale.data,null);
  assert.match(stale.error.message,/session modifiés/);
 }finally{s.close();}
});
test('broker preserves DCG, collection and filter without putting credentials in URLs',async()=>{const s=page({hash:'#phasmophobia'});try{await s.w.DCGSession.openGame(ids.b,'catalogue',{collection:ids.ownerB,possession:'owned'});const url=new URL(s.frames[0].location.href),p=new URLSearchParams(url.hash.split('?')[1]);assert.equal(url.origin,'https://tcg.yekelle-boulet.workers.dev');assert.equal(p.get('dcg'),ids.b);assert.equal(p.get('collection'),ids.ownerB);assert.equal(p.get('possession'),'owned');assert.match(p.get('portal_bridge'),/^[0-9a-f-]{36}$/);assert.equal(p.get('portal_frame'),'1');assert.equal(s.w.location.hash,'#tcg/jeu');assert.equal(s.windows.length,0);assert.doesNotMatch(url.href,/FICTITIOUS_ACCESS|NEVER_TRANSFER_THIS|access_token|refresh_token/);}finally{s.close();}});
test('broker requires exact origin, window, nonce and DCG; only an access token is transferred',async()=>{const s=page({hash:'#phasmophobia'});try{await s.w.DCGSession.openGame(ids.a);const child=s.frames[0],nonce=new URLSearchParams(new URL(child.location.href).hash.split('?')[1]).get('portal_bridge');const send=(overrides={},source=child,origin='https://tcg.yekelle-boulet.workers.dev')=>{const e=new s.w.MessageEvent('message',{origin,data:{kind:'dcg-session-request',nonce,dcg:ids.a,request:crypto.randomUUID(),action:'read',...overrides}});Object.defineProperty(e,'source',{value:source});s.w.dispatchEvent(e);};send({},child,'https://foreign.invalid');send({},{});send({nonce:ids.ownerB});send({dcg:ids.b});await tick();assert.equal(child.messages.length,0);send();await tick();assert.equal(child.messages.length,1);assert.equal(child.messages[0].origin,'https://tcg.yekelle-boulet.workers.dev');assert.equal(child.messages[0].value.session.access_token,(await s.raw.auth.getSession()).data.session.access_token);assert.doesNotMatch(JSON.stringify(child.messages),/NEVER_TRANSFER_THIS|refresh_token/);await s.auth(ids.onlyA);const count=child.messages.length;send();await tick();assert.equal(child.messages.length,count);}finally{s.close();}});
test('direct scoped game URL and foreign local origins fail closed before regular Auth',async()=>{const {JSDOM}=require('jsdom');for(const href of ['https://tcg.yekelle-boulet.workers.dev/#/boosters?dcg='+ids.a,'https://tcg.yekelle-boulet.workers.dev/#/streamer']){const d=new JSDOM('',{url:href,runScripts:'outside-only'});try{d.window.eval(read('public/modules/dcg/portal-session.js'));await assert.rejects(d.window.DCGSession.connectGame(),/portail/);}finally{d.window.close();}}const d=new JSDOM('',{url:'http://127.0.0.1:3000',runScripts:'outside-only'});try{d.window.DCG_LOCAL_ORIGINS={site:'https://foreign.invalid',game:'http://127.0.0.1:3001'};assert.throws(()=>d.window.eval(read('public/modules/dcg/portal-session.js')),/locales/);}finally{d.window.close();}});
test('05 — session absente ou remplacée pendant le choix du DCG, aucune navigation',async()=>{
 for(const mode of ['absent','replaced','pending-logout','foreign']){
  const s=page({hash:'#phasmophobia',user:mode==='absent'?null:ids.shared});
  try{
   const first=s.raw.auth.getSession;
   let reads=0;
   s.raw.auth.getSession=async()=>{
    if(++reads===2&&mode==='replaced'){
     s.setToken('e30.'+Buffer.from(JSON.stringify({session_id:ids.ownerB})).toString('base64url')+'.fixture');
    }
    return first();
   };
   if(mode==='pending-logout')s.w.DEADELUSTV_AUTH.signingOut=true;
   await assert.rejects(s.w.DCGSession.openGame(ids.a,'boosters',{
    direct:true,expectedViewerId:mode==='foreign'?ids.onlyA:ids.shared
   }));
   assert.equal(s.navigations.length,0);
   assert.equal(s.frames.length,0);
   assert.equal(s.windows.length,0);
  }finally{s.close();}
 }
});

test('05 — une seconde sélection annule un premier clic encore en attente',async()=>{
 const s=page({hash:'#phasmophobia'});
 try{
  const open=id=>s.w.DCGSession.openGame(id,'boosters',{direct:true,expectedViewerId:ids.shared});
  await Promise.all([open(ids.a),open(ids.b)]);
  assert.equal(s.navigations.length,1);
  assert.equal(s.navigations[0].body.dcg,ids.b);
  assert.equal(s.navigations[0].target,'_self');
  assert.equal(s.frames.length,0);
 }finally{s.close();}
});

test('Eligible Streamer uses the portal session without preselecting a community', async () => {
  const s = page({streamerAccess:'eligible'});
  try {
    await until(()=>s.d.querySelector('[data-dcg]'));
    assert.equal(s.d.querySelector('[data-portal-streamer]').hidden,true);
    await s.go('#tcg/mon-compte');
    await until(()=>s.d.querySelector('[data-portal-streamer]'));
    const button = s.d.querySelector('[data-portal-streamer]');
    assert.equal(button.hidden,false);
    assert.equal(button.tagName, 'BUTTON');
    button.click();
    await tick();
    const url = new URL(s.frames[0].location.href);
    assert.equal(url.hash.split('?')[0], '#/streamer');
    const params=new URLSearchParams(url.hash.split('?')[1]);
    assert.equal(params.has('dcg'),false);
    assert.equal(params.get('commencer'),'1');
    assert.equal(s.signed, 0);
  } finally { s.close(); }
});

test('only the owner of a launched DCG gets Mon DCG and opens its boosters',async()=>{
 for(const launched of [false,true]){
  const s=page({user:ids.ownerA,rpc:async(n,a,normal)=>{
   const r=await normal(n,a);
   if(a.p_action==='memberships')r.data.data.items[0].launched=launched;
   return r;
  }});
  try{
   await until(()=>s.d.querySelector('[data-dcg]'));
   const label=s.d.querySelector('[data-portal-streamer-label]');
   assert.equal(label.textContent,launched?'Mon DCG':'Reprendre la préparation');
   label.click();
   await until(()=>launched?s.navigations.length===1:s.frames[0]?.location.href.includes('#/'));
   assert.equal(s.frames.length,launched?0:1);
   if(launched){
    assert.equal(s.navigations[0].body.code,'k7m2p4');
    assert.equal(s.navigations[0].body.dcg,ids.a);
    assert.equal(s.navigations[0].url.pathname,'/api/dcg/session');
   }else{
    const [route,query]=new URL(s.frames[0].location.href).hash.split('?');
    const params=new URLSearchParams(query);
    assert.equal(route,'#/streamer');
    assert.equal(params.get('chaine'),null);
    assert.equal(params.get('commencer'),'1');
   }
   assert.equal(s.signed,0);
   await s.auth(null);
   assert.equal(label.textContent,'Je suis Streamer');
   assert.equal(s.d.querySelector('[data-portal-viewer]').hidden,false);
  }finally{s.close();}
 }
});

test('Twitch returns to the portal and opens Streamer in the same tab',async()=>{
 let params;
 const s=page({user:null,onSignIn:options=>{params=options;}});
 let returning;
 try{
  s.d.querySelector('[data-portal-streamer]').click();
  await tick();
  assert.equal(s.signed,1);
  assert.equal(params,undefined);
  assert.equal(s.windows.length,0);
  assert.equal(s.frames.length,0);
  const marker=s.w.sessionStorage.getItem('dcg:streamer-login-until');
  assert.ok(Number(marker)>Date.now());
  returning=page({user:ids.ownerA,search:'?code=fictitious',sessionStorage:{'dcg:streamer-login-until':marker}});
  await until(()=>returning.frames[0]?.location.href.includes('#/streamer'));
  assert.equal(returning.w.location.hash,'#tcg/jeu');
  assert.equal(returning.windows.length,0);
  assert.equal(returning.w.sessionStorage.getItem('dcg:streamer-login-until'),null);
  const scope=new URL(returning.frames[0].location.href).hash;
  assert.match(scope,/commencer=1/);
  assert.equal(returning.w.history.state.dcgFrame.actor,ids.ownerA);
  assert.equal(returning.w.history.state.dcgFrame.id,null);
 }finally{returning?.close();s.close();}
});

test('the game closes when the portal navigates to another section',async()=>{
 const s=page();
 try{
  await s.w.DCGSession.openGame(ids.a);
  assert.equal(s.w.location.hash,'#tcg/jeu');
  assert.equal(s.frames[0].closed,false);
  await s.go('#tcg/regles');
  assert.equal(s.frames[0].closed,true);
  assert.equal(s.d.querySelector('iframe.dcg-game-frame'),null);
  assert.equal(s.windows.length,0);
 }finally{s.close();}
});

test('the broker rejects mismatched account before mounting the frame',async()=>{
 const s=page();
 try{
  await assert.rejects(s.w.DCGSession.openGame(ids.a,'boosters',{expectedViewerId:ids.ownerA}),/Reconnecte-toi/);
  assert.equal(s.frames.length,0);
  assert.equal(s.windows.length,0);
 }finally{s.close();}
});

test('TEST builds allow Cloudflare while the explicit OVH command still fails', () => {
  const { spawnSync } = require('node:child_process');
  const path = require('node:path');
  const script = path.join(__dirname, 'hold-dcg-portal-publication.cjs');
  for (const flags of [{ CF_PAGES: '1' }, { WORKERS_CI: '1' }]) {
    const options = { encoding: 'utf8', env: { ...process.env, ...flags } };
    const build = spawnSync(process.execPath, [script], options);
    assert.equal(build.status, 0, build.stderr);
    const ovh = spawnSync(process.execPath, [script, '--publication'], options);
    assert.equal(ovh.status, 1, ovh.stderr);
    assert.match(ovh.stderr, /DCG_PORTAL_PUBLICATION_HOLD/);
  }
  const workflow = read('.github/workflows/deploy-ovh.yml');
  assert.match(workflow, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /run: node scripts\/hold-dcg-portal-publication\.cjs --publication/);
  assert.ok(workflow.indexOf('--publication') < workflow.indexOf('backup_publication.py --phase avant'));
});

test('Pages excludes the retired live relay, publication hold and dependency installation hooks', () => {
  const { existsSync } = require('node:fs');
  const path = require('node:path');
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(Object.hasOwn(pkg.scripts, 'preinstall'), false);
  assert.equal(Object.hasOwn(lock.packages[''], 'hasInstallScript'), false);
  assert.deepEqual(pkg.devDependencies, lock.packages[''].devDependencies);
  for (const file of ['functions/api/dcg-publication-hold.js', 'functions/api/dcg-live-status.js',
    'public/package.json', 'public/package-lock.json']) {
    assert.equal(existsSync(path.join(__dirname, '..', file)), false, file);
  }
});

test('a failed live lookup stays local to its DCG without calling the retired relay', async () => {
  const reads = new Set();
  const s = page({ rpc(name, args, normal) {
    if (name === 'tcg_portal' && args.p_action === 'live') {
      reads.add(args.p_payload.dcg_id);
      if (args.p_payload.dcg_id === ids.a) return { data: null, error: { message: 'Unavailable' } };
    }
    return normal(name, args);
  } });
  try {
    const fetch = s.w.fetch;
    const legacyRequests = [];
    s.w.fetch = (input, ...options) => {
      const url = new URL(input.url ?? input, s.w.location.href);
      if (url.pathname === '/api/dcg-live-status') legacyRequests.push(url.pathname);
      return fetch(input, ...options);
    };
    const badge = id => s.d.querySelector(`[data-dcg="${id}"] [data-portal-live]`);
    await until(() => badge(ids.b)?.hidden === false);
    await tick();
    assert.deepEqual(reads, new Set([ids.a, ids.b]));
    assert.equal(badge(ids.a).hidden, true);
    assert.deepEqual(legacyRequests, []);
  } finally { s.close(); }
});

test('only the authorized game frame can save its current route and start an external approval',async()=>{
 const s=page({hash:'#phasmophobia'});
 try{
  await s.w.DCGSession.openGame(ids.a);
  const target=s.frames[0];
  const hash=new URL(target.location.href).hash;
  const nonce=new URLSearchParams(hash.split('?')[1]).get('portal_bridge');
  function send(data,source=target){
   const event=new s.w.MessageEvent('message',{origin:'https://tcg.yekelle-boulet.workers.dev',
    data:{nonce,dcg:ids.a,...data}});
   Object.defineProperty(event,'source',{value:source});
   s.w.dispatchEvent(event);
  }
  const route={kind:'dcg-frame-route',hash:'#/catalogue?chaine=k7m2p4'};
  const approvals=[];
  const approval='https://www.paypal.com/webapps/billing/subscriptions?ba_token=BA-FICTITIOUS';
  s.w.DEADELUSTV_PAYPAL_NAVIGATION={
   approvalUrl:href=>href===approval?href:null,
   openApproval:(...args)=>{approvals.push(args);}
  };
  const payment={kind:'dcg-frame-navigate',action:'paypal',href:approval};
  send(payment);
  await tick();
  assert.equal(approvals.length,0);
  send({kind:'dcg-session-request',action:'read',request:crypto.randomUUID()});
  await until(()=>target.messages.length===1);
  send(route,{});
  assert.equal(s.w.history.state.dcgFrame.path,'boosters');
  send(route);
  assert.equal(s.w.history.state.dcgFrame.path,'catalogue');
  send({...payment,href:'https://example.invalid/pay'});
  await tick();
  assert.equal(approvals.length,0);
  send(payment);
  await until(()=>approvals.length===1);
  assert.equal(approvals[0][0],approval);
  assert.match(approvals[0][1],/dcg_frame_return=paypal#tcg\/jeu$/);
  assert.equal(approvals[0][2].resumeFrame,true);
  const saved=JSON.parse(s.w.sessionStorage.getItem('dcg:frame-return'));
  assert.equal(saved.state.path,'catalogue');
  assert.equal(saved.state.id,ids.a);
  assert.equal(saved.state.options.dcgCode,'k7m2p4');
  assert.doesNotMatch(JSON.stringify(saved),/FICTION|access_token|refresh_token|ba_token/);
 }finally{s.close();}
});

test('ADM-04 · pas de lecture au repos, refus sans départ puis accès après autorisation',async()=>{
 let status='not_admitted';
 const s=page({rpc:(name,args,normal)=>name==='tcg_streamer_access'
  ?{data:{actor_id:ids.shared,status}}:normal(name,args)});
 const button=()=>s.d.querySelector('[data-portal-streamer]');
 const note=()=>s.d.querySelector('[data-portal-streamer-status]');
 const reads=()=>s.calls.filter(c=>c.name==='tcg_streamer_access').length;
 try{
  await until(()=>s.d.querySelector('[data-dcg]'));
  await s.go('#tcg/mon-compte');await until(button);
  assert.equal(reads(),0);
  button().click();button().click();await until(()=>!note().hidden);
  assert.match(note().textContent,/pas encore autorisé.+Viewer/);
  assert.equal(s.d.querySelector('[data-streamer-intro]').hidden,true);
  assert.equal(reads(),1);assert.equal(s.frames.length,0);assert.equal(s.signed,0);
  const viewer=s.d.querySelector('[data-streamer-discover]');
  assert.equal(viewer.hidden,false);assert.equal(viewer.getAttribute('href'),'#tcg');
  viewer.click();await until(()=>s.d.querySelector('[data-dcg]'));
  assert.equal(reads(),1);assert.equal(s.frames.length,0);
  await s.go('#tcg/mon-compte');await until(button);status='paused';
  button().click();await until(()=>!note().hidden);
  assert.match(note().textContent,/autorisé.+pause.+Viewer/);
  assert.equal(s.frames.length,0);assert.equal(s.navigations.length,0);
  status='eligible';button().click();await until(()=>s.frames.length);
  assert.equal(reads(),3);assert.equal(s.signed,0);
  assert.match(s.frames[0].location.href,/#\/streamer\?commencer=1/);
 }finally{s.close();}
});

test('ADM-04 · une erreur ou une réponse étrangère ne devient pas un refus personnel',async()=>{
 for(const reply of [{error:{code:'PGRST202',message:'détail privé'}},{data:{actor_id:ids.ownerA,status:'eligible'}},{data:{actor_id:ids.shared,status:'unexpected'}}]){
  const s=page({hash:'#tcg/mon-compte',rpc:(name,args,normal)=>name==='tcg_streamer_access'?reply:normal(name,args)});
  try{
   await until(()=>s.d.querySelector('[data-portal-streamer]'));
   s.d.querySelector('[data-portal-streamer]').click();
   await until(()=>s.d.querySelector('[data-portal-streamer-status]:not([hidden])'));
   const message=s.d.querySelector('[data-portal-streamer-status]').textContent;
   assert.match(message,/Impossible de vérifier/);
   assert.doesNotMatch(message,/privé|PGRST|pas encore autorisé/);
   assert.equal(s.frames.length,0);assert.equal(s.signed,0);
  }finally{s.close();}
 }
});

test('ADM-04 · une autorisation reçue après un changement de compte ne lance rien',async()=>{
 let finish;
 const s=page({hash:'#tcg/mon-compte',rpc:(name,args,normal)=>name==='tcg_streamer_access'
  ?new Promise(resolve=>{finish=resolve;}):normal(name,args)});
 try{
  await until(()=>s.d.querySelector('[data-portal-streamer]'));
  s.d.querySelector('[data-portal-streamer]').click();await until(()=>finish);
  await s.auth(ids.ownerB);finish({data:{actor_id:ids.shared,status:'eligible'}});await tick();
  assert.equal(s.frames.length,0);assert.equal(s.navigations.length,0);
  assert.equal(s.d.querySelector('[data-portal-streamer-status]').hidden,true);
 }finally{s.close();}
});

test('ADM-04 · retour de connexion sans adhésion, recherche Viewer depuis l’accueil',async()=>{
 const s=page({memberships:[],search:'?streamer_entry=1'});
 try{
  await until(()=>s.d.querySelector('[data-portal-streamer]:not([hidden])'));
  assert.equal(s.calls.some(c=>c.name==='tcg_streamer_access'),false);
  s.d.querySelector('[data-portal-streamer]').click();
  await until(()=>s.d.querySelector('button[data-streamer-discover]:not([hidden])'));
  assert.match(s.d.querySelector('[data-portal-streamer-status]').textContent,/Viewer/);
  s.d.querySelector('button[data-streamer-discover]').click();
  assert.ok(s.d.querySelector('[data-portal-search-dialog]').open);
  assert.equal(s.calls.some(c=>c.name.includes('join')||c.name==='tcg_accept_rule'),false);
  assert.equal(s.frames.length,0);assert.equal(s.signed,0);
 }finally{s.close();}
});
