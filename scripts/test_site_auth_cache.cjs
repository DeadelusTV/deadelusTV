'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {fixture,tick,deferred}=require('./helpers/site-auth-fixture.cjs');
const all={phasmo_news_editors:true,phasmo_journal_editors:true,crew:'admin',staff:true};
function scenario(name,options,run){test(name,async()=>{const p=fixture(options);try{await run(p);}finally{p.close();}});}
const visible=(p,kind)=>!p.$('site-account-'+kind+'-link').hidden;
const count=(p,name)=>p.calls.filter(c=>c.name===name).length;
const pointer=(p,element,type,pointerType='mouse')=>element.dispatchEvent(new p.w.PointerEvent(type,{pointerType}));

scenario('private portal calls cannot fall back to the public key after sign-out', {user:null}, async p=>{
  let send, project, publicKey;
  const seen=[];
  p.w.Headers=Headers;
  p.w.fetch=async (input,init)=>{seen.push([input,init]);return {ok:true};};
  p.w.supabase.createClient=(url,key,options)=>{
    project=url;
    publicKey=key;
    send=options.global.fetch;
    return p.client;
  };
  await p.api.getClient();
  const rpc=project+'/rest/v1/rpc/tcg_portal';
  const anonymous={method:'POST',headers:{apikey:publicKey,authorization:'Bearer '+publicKey}};
  await assert.rejects(send(rpc+'?select=*',anonymous),/Connexion Twitch requise/);
  await assert.rejects(send(rpc,{method:'POST'}),/Connexion Twitch requise/);
  assert.equal(seen.length,0);
  const viewer={method:'POST',headers:{apikey:publicKey,authorization:'Bearer fictitious-session'}};
  await send(rpc,viewer);
  await send(rpc+'_directory',anonymous);
  await send(rpc+'_community',anonymous);
  assert.deepEqual(seen,[[rpc,viewer],[rpc+'_directory',anonymous],[rpc+'_community',anonymous]]);
});

async function userTransport(p) {
  let send, endpoint;
  const calls=[];
  p.w.supabase.createClient=(url,key,options)=>{
    endpoint=url+'/auth/v1/user';
    send=options.global.fetch;
    return p.client;
  };
  await p.api.getClient();
  p.w.fetch=(input,init)=>{
    const result=deferred();
    calls.push({input,init,...result});
    return result.promise;
  };
  return {send,endpoint,calls};
}

scenario('identity GETs run two at a time without sharing responses, including 401 and network failure',{},async p=>{
  const {send,endpoint,calls}=await userTransport(p);
  const jobs=Array.from({length:7},(_,i)=>send(endpoint,{headers:{authorization:'Bearer fixture-'+i}}));
  const results=Promise.allSettled(jobs);
  assert.equal(calls.length,2);
  for(let i=0;i<jobs.length;i++){
    assert.equal(calls.length,Math.min(i+2,jobs.length));
    assert.equal(calls[i].init.headers.authorization,'Bearer fixture-'+i);
    assert.equal(calls[i].init.cache,'no-store');
    if(i===1)calls[i].reject(Error('offline'));
    else calls[i].resolve({status:i===0?401:200,index:i});
    await tick();
  }
  const replies=await results;
  assert.equal(replies[0].value.status,401);
  assert.equal(replies[1].reason.message,'offline');
  assert.deepEqual(replies.slice(2).map(r=>r.value.index),[2,3,4,5,6]);
});

scenario('only GET on the configured identity endpoint uses the queue and no-store',{},async p=>{
  const {send,endpoint,calls}=await userTransport(p);
  const options={cache:'reload',credentials:'omit'};
  const jobs=[send(new Request(endpoint)),send(new URL(endpoint),{method:'get'}),
    send(endpoint,{method:'PUT'}),send(new Request(endpoint,{method:'POST'})),
    send(endpoint+'/identities',options),send('https://example.test/auth/v1/user',options),
    send(endpoint.replace('https:','http:'),options)];
  assert.equal(calls.length,7);
  assert.deepEqual(calls.map(c=>c.init.cache),['no-store','no-store',undefined,undefined,'reload','reload','reload']);
  assert.equal(calls[4].init,options);
  calls.forEach(c=>c.resolve({ok:true}));
  await Promise.all(jobs);
});

scenario('an aborted queued request does not consume the next identity slot',{},async p=>{
  const {send,endpoint,calls}=await userTransport(p);
  const controller=new AbortController();
  const jobs=[send(endpoint),send(endpoint)];
  const aborted=send(endpoint,{signal:controller.signal});
  jobs.push(send(endpoint,{headers:{test:'next'}}));
  controller.abort();
  await assert.rejects(aborted,{name:'AbortError'});
  calls[1].resolve({ok:true});
  await tick();
  assert.equal(calls.length,3);
  assert.equal(calls[2].init.headers.test,'next');
  calls[0].resolve({ok:true});
  calls[2].resolve({ok:true});
  await Promise.all(jobs);
});

for(const change of ['signout','account','token']){
  scenario('reject active and queued identity checks on '+change,{},async p=>{
    const {send,endpoint,calls}=await userTransport(p);
    p.signedIn();
    const jobs=Promise.allSettled([send(endpoint),send(endpoint),send(endpoint)]);
    if(change==='token')p.renew();
    else p.change(change==='account'?'bob':null);
    calls.slice().forEach(c=>c.resolve({ok:true}));
    await tick();
    assert.equal(calls.length,2);
    assert.ok((await jobs).every(result=>result.reason?.message==='session_changed'));
    const fresh=send(endpoint);
    calls[2].resolve({ok:false,status:401});
    assert.equal((await fresh).status,401);
  });
}

for(const blockedStorage of [false,true]) scenario('anonymous remains lazy; blocked storage='+blockedStorage,{user:null,blockedStorage},async p=>{
  const toggle=p.$('site-account-toggle');
  pointer(p,toggle,'pointerenter');
  assert.equal(p.$('site-account-menu').hidden,true);
  pointer(p,toggle,'pointerleave');
  await p.advance(500);
  assert.equal(p.$('site-account-menu').hidden,true);
  toggle.focus();
  await tick();assert.equal(p.created,0);assert.equal(p.calls.length,0);
  p.click();await tick();assert.equal(p.created,1);assert.equal(p.permissionsCount(),0);
  assert.equal(p.$('site-account-menu').hidden,false);
  assert.equal(p.api.userId,null);assert.equal(p.$('site-account-signin').hidden,false);
});
for(const [name,rights,expected] of [
  ['viewer',{},[false,false,false]],
  ['News editor',{phasmo_news_editors:true},[true,false,false]],
  ['News admin',{phasmo_news_admins:true},[true,false,false]],
  ['Carnet editor',{phasmo_journal_editors:true},[false,true,false]],
  ['Carnet admin',{phasmo_journal_admins:true},[false,true,false]],
  ['Crew helper',{crew:'helper'},[false,false,true]],
  ['Crew admin',{crew:'admin'},[false,false,true]],
  ['cumulative permissions',all,[true,true,true]]
]) scenario(name+' retains independent permissions',{rights},async p=>{
  await p.api.refresh();
  assert.deepEqual(['news','journal','crew'].map(k=>visible(p,k)),expected);
  assert.equal(p.api.userId,'alice');
  if(rights.crew){assert.equal(p.$('site-account-crew-link').hash,rights.crew==='admin'?'#crewmongus/admin':'#crewmongus/entry');}
});

scenario('saved session preloads; ten reopenings do no work and preserve avatar, support and notifications',{stored:true,rights:all,contact:true},async p=>{
  await tick();assert.equal(p.api.userId,'alice');assert.equal(p.permissionsCount(),5);
  const avatar=p.$('site-account-toggle').querySelector('img'), calls=p.calls.length;
  const supportCalls=count(p,'site_support_access');
  const mine=p.w.document.querySelector('[data-contact-mine-open]');
  assert.equal(mine.hidden,false);assert.equal(mine.querySelector('[data-contact-unread]').textContent,'2');
  assert.equal(p.w.document.querySelector('[data-contact-admin-open]').hidden,false);
  const events=p.events.filter(e=>e.name==='deadelustv:auth-change').length;
  for(let i=0;i<10;i++){p.click();assert.equal(visible(p,'news'),true);p.click();await tick();}
  assert.equal(p.calls.length,calls);assert.equal(count(p,'site_support_access'),supportCalls);
  assert.equal(p.events.filter(e=>e.name==='deadelustv:auth-change').length,events);
  assert.equal(p.$('site-account-toggle').querySelector('img'),avatar);
});

scenario('rapid clicks and explicit concurrent refreshes share one verification; independent services start in parallel',{rights:all},async p=>{
  const wait=deferred();p.handlers.phasmo_news_editors=()=>wait.promise;
  const first=p.api.refresh();await tick();
  for(let i=0;i<20;i++)p.click();
  const second=p.api.refresh();assert.equal(first,second);
  await tick();assert.equal(p.permissionsCount(),5);assert.equal(count(p,'user'),1);
  assert.equal(visible(p,'journal'),true);assert.equal(visible(p,'crew'),true);assert.equal(count(p,'tcg_is_admin'),0);
  wait.resolve({data:{enabled:true}});await first;
  assert.equal(visible(p,'news'),true);
});

scenario('News tab shares an in-flight check and cached result with the menu',{rights:all},async p=>{
  const wait=deferred();p.handlers.phasmo_news_editors=()=>wait.promise;
  const first=p.api.refresh();await tick();p.openNews();p.click();await tick();
  assert.equal(count(p,'user'),1);assert.equal(count(p,'phasmo_news_editors'),1);
  wait.resolve({data:{enabled:true}});await first;await tick();
  assert.equal(p.$('phasma-news-editor-link').hidden,false);
  const n=p.calls.length;
  for(let i=0;i<10;i++){p.openNews(false);p.openNews();p.click();p.click();await tick();}
  assert.equal(p.calls.length,n);
});

scenario('60-second expiry revalidates without clearing links; simulated revocation reaches both News surfaces',{rights:all},async p=>{
  await p.api.refresh();p.openNews();await tick();
  await p.advance(59999);assert.equal(p.permissionsCount(),5);
  const wait=deferred();p.handlers.phasmo_news_editors=()=>wait.promise;
  p.rights({...all,phasmo_news_editors:false});
  await p.advance(1);assert.equal(p.permissionsCount(),10);
  assert.equal(visible(p,'news'),true);assert.equal(visible(p,'journal'),true);
  assert.equal(p.$('phasma-news-editor-link').hidden,false);
  wait.resolve({data:{enabled:false}});await tick();
  assert.equal(visible(p,'news'),false);assert.equal(p.$('phasma-news-editor-link').hidden,true);
  assert.equal(visible(p,'journal'),true);
});

scenario('explicit refresh bypasses a fresh cache, preserves avatar and applies revocation',{rights:all},async p=>{
  await p.api.refresh();const avatar=p.$('site-account-toggle').querySelector('img');
  p.rights({});await p.api.refresh();assert.equal(p.permissionsCount(),10);
  assert.equal(visible(p,'news'),false);assert.equal(p.$('site-account-toggle').querySelector('img'),avatar);
});

for(const [service,kind] of [['phasmo_news_editors','news'],['phasmo_journal_editors','journal'],['crew:status','crew']]) {
  scenario('isolated '+service+' failure closes only that display permission',{rights:all},async p=>{
    await p.api.refresh();p.handlers[service]=async()=>{throw Error('simulated outage');};
    await p.api.refresh();
    for(const k of ['news','journal','crew'])assert.equal(visible(p,k),k!==kind,k);
  });
}

for (const status of [500,503,408,429,0]) scenario('temporary identity error '+status+' suspends private links and recovers without logout',{rights:all,contact:true},async p=>{
  await p.api.refresh();await tick();
  const exits=[];p.w.addEventListener('deadelustv:auth-change',e=>{if(!e.detail.authenticated)exits.push(1);});
  p.handlers.user=()=>({error:{status}});
  await p.api.refresh();
  assert.equal(p.api.verificationPending,true);
  assert.equal(p.api.userId,null);
  assert.match(p.$('site-account-status').textContent,/Vérification en attente/);
  assert.equal(p.$('site-account-signin').hidden,true);
  assert.equal(p.$('site-account-retry').hidden,false);
  for(const k of ['news','journal','crew'])assert.equal(visible(p,k),false);
  assert.equal(p.w.document.querySelector('[data-contact-mine-open]').hidden,true);
  delete p.handlers.user;
  await p.advance(2000);
  assert.equal(p.api.verificationPending,false);
  assert.equal(p.api.userId,'alice');
  assert.ok(visible(p,'news'));
  assert.equal(p.$('site-account-retry').hidden,true);
  assert.deepEqual(exits,[]);
});

scenario('temporary error at startup has a bounded retry budget and manual recovery',{},async p=>{
  p.handlers.user=async()=>{throw new TypeError('network')};
  await p.api.refresh();await p.advance(90000);
  assert.equal(count(p,'user'),4);
  assert.equal(p.api.verificationPending,true);
  delete p.handlers.user;p.$('site-account-retry').click();await tick();
  assert.equal(p.api.userId,'alice');
  await p.advance(60000);assert.equal(count(p,'user'),5);
});

scenario('pending identity cannot revive a previous account or a signed out session',{rights:all},async p=>{
  await p.api.refresh();p.handlers.user=()=>({error:{status:500}});await p.api.refresh();
  const stale=deferred();p.handlers.user=()=>stale.promise;
  const retry=p.api.refresh();await tick();p.rights({});delete p.handlers.user;
  p.change('bob');await p.advance(0);
  stale.resolve({data:{user:{id:'alice'}}});await retry;
  assert.equal(p.api.userId,'bob');assert.equal(visible(p,'news'),false);
  p.handlers.user=()=>({error:{status:500}});await p.api.refresh();
  await p.api.signOut();const n=count(p,'user');await p.advance(60000);
  assert.equal(count(p,'user'),n);assert.equal(p.api.userId,null);assert.equal(p.api.verificationPending,false);
});

for (const [status,code] of [[401,'bad_jwt'],[403,'forbidden'],[400,'refresh_token_not_found']])
scenario('definitive refusal '+status+' offers sign-in without a retry',{},async p=>{
  await p.api.refresh();
  p.handlers.user=()=>({error:{status,code}});await p.api.refresh();
  await p.advance(30000);assert.equal(count(p,'user'),2);
  assert.equal(p.api.verificationPending,false);assert.equal(p.api.userId,null);
  assert.equal(p.$('site-account-signin').hidden,false);
});

for(const scope of ['local','global']) scenario('portal signout scope '+scope+' is explicit',{},async p=>{
  await p.api.refresh();
  const calls=[];p.client.auth.signOut=async options=>{calls.push(options.scope);return {error:null};};
  p.w.confirm=()=>false;
  const all=p.$('site-account-signout-all');assert.equal(all.hidden,false);
  all.click();await tick();assert.deepEqual(calls,[]);assert.equal(p.api.userId,'alice');
  p.w.confirm=()=>true;
  (scope==='global'?all:p.$('site-account-signout')).click();await tick();
  assert.deepEqual(calls,[scope]);assert.equal(p.api.userId,null);
});

scenario('a new account cannot inherit an old global signout confirmation',{},async p=>{
  await p.api.refresh();p.w.confirm=()=>true;
  const calls=[];p.client.auth.signOut=async options=>{calls.push(options.scope);return {error:null};};
  p.silentChange('bob');await p.api.signOut('global');
  assert.deepEqual(calls,[]);assert.equal(p.api.userId,'bob');
});

scenario('network outage after expiry invalidates identity and all display permissions',{rights:all,contact:true},async p=>{
  await p.api.refresh();await tick();p.openNews();await tick();
  p.handlers.user=async()=>{throw Error('offline');};await p.advance(60000);
  assert.equal(p.api.userId,null);assert.equal(p.$('phasma-news-editor-link').hidden,true);
  for(const k of ['news','journal','crew'])assert.equal(visible(p,k),false);
  assert.equal(p.w.document.querySelector('[data-contact-mine-open]').hidden,true);
});

scenario('a stalled permission fails closed after 15 seconds and a late success cannot restore it',{rights:all},async p=>{
  await p.api.refresh();p.click();const wait=deferred();p.handlers.phasmo_news_editors=()=>wait.promise;
  await p.advance(60000);assert.equal(visible(p,'news'),true);
  await p.advance(15000);assert.equal(visible(p,'news'),false);assert.equal(visible(p,'journal'),true);
  wait.resolve({data:{enabled:true}});await tick();assert.equal(visible(p,'news'),false);
});

scenario('signout during all pending services hides immediately and rejects old results',{rights:all},async p=>{
  await p.api.refresh();p.openNews();await tick();const waits=[];
  for(const name of ['phasmo_news_editors','phasmo_journal_editors','crew:status']){
    const wait=deferred();waits.push([name,wait]);p.handlers[name]=()=>wait.promise;
  }
  const pending=p.api.refresh();await tick();
  let explicitLogout=false;
  p.w.addEventListener('deadelustv:auth-change',event=>{
    if(event.detail.userId===null)explicitLogout=p.api.signingOut;
  });
  const logout=p.api.signOut();
  assert.equal(p.api.userId,null);assert.equal(p.$('phasma-news-editor-link').hidden,true);
  assert.equal(explicitLogout,true);
  for(const k of ['news','journal','crew'])assert.equal(visible(p,k),false);
  await logout;assert.equal(p.api.signingOut,false);
  for(const [name,wait] of waits)wait.resolve(name==='crew:status'?{role:'admin',expires_at:new Date(p.now+300000).toISOString()}:{data:{enabled:true}});
  await pending;await tick();assert.equal(p.api.userId,null);
  for(const k of ['news','journal','crew'])assert.equal(visible(p,k),false);
});

for(const sameUser of [false,true]) scenario('old response cannot restore access after '+(sameUser?'a new session of the same account':'an account change'),{rights:all},async p=>{
  await p.api.refresh();const wait=deferred();p.handlers.phasmo_news_editors=item=>item.session==='session-1'?wait.promise:{data:{enabled:false}};
  const old=p.api.refresh();await tick();p.rights({});p.change(sameUser?'alice':'bob');
  assert.equal(visible(p,'news'),false);assert.equal(p.api.userId,null);
  await p.advance(0);assert.equal(p.api.userId,sameUser?'alice':'bob');
  wait.resolve({data:{enabled:true}});await old;await tick();
  assert.equal(visible(p,'news'),false);assert.equal(p.$('site-account-dcg-admin-link'),null);
});

scenario('token refresh forces a check and discards a pending old response',{rights:all},async p=>{
  await p.api.refresh();const wait=deferred();let n=0;
  p.handlers.phasmo_news_editors=()=>++n===1?wait.promise:{data:{enabled:false}};
  const old=p.api.refresh();await tick();p.rights({});p.renew();await p.advance(0);
  assert.equal(p.api.userId,'alice');assert.equal(visible(p,'news'),false);assert.equal(count(p,'user'),3);
  wait.resolve({data:{enabled:true}});await old;assert.equal(visible(p,'news'),false);
});

scenario('local session invalidation and expiry clear pending display immediately',{rights:all},async p=>{
  await p.api.refresh();p.expireIn(1000);await p.advance(0);await p.advance(1000);
  assert.equal(p.api.userId,null);for(const k of ['news','journal','crew'])assert.equal(visible(p,k),false);
});

scenario('Crew status expires independently; its display cache cannot issue or reuse a lease',{rights:{...all,crewTTL:1000}},async p=>{
  await p.api.refresh();p.click();const wait=deferred();p.handlers['crew:status']=()=>wait.promise;
  await p.advance(1000);assert.equal(visible(p,'crew'),false);assert.equal(visible(p,'news'),true);
  const lease=await p.api.getCrewAccess({action:'session'});assert.equal(lease.session.access_token,'FICTION_CREW');
  assert.equal(count(p,'crew:session'),1);
  await p.advance(1000);await p.api.getCrewAccess({action:'session'});assert.equal(count(p,'crew:session'),2);
  wait.resolve({role:'helper',expires_at:new Date(p.now-1).toISOString()});await tick();assert.equal(visible(p,'crew'),false);
});

scenario('concurrent Crew lease requests share only their action; force and lease expiry remain effective',{rights:all},async p=>{
  await p.api.refresh();const wait=deferred();p.handlers['crew:session']=()=>wait.promise;
  const a=p.api.getCrewAccess({action:'session'}),b=p.api.getCrewAccess({action:'session'});await tick();
  assert.equal(count(p,'crew:session'),1);
  wait.resolve({role:'admin',expires_at:new Date(p.now+300000).toISOString(),session:{access_token:'FICTION'}});
  await Promise.all([a,b]);await p.api.getCrewAccess({action:'session'});assert.equal(count(p,'crew:session'),1);
  delete p.handlers['crew:session'];await p.api.getCrewAccess({action:'session',force:true});assert.equal(count(p,'crew:session'),2);
});

for(const origin of ['https://www.deadelustv.com','https://deadelustv.pages.dev.evil.test']) scenario('no dedicated Admin shortcut on '+origin,{rights:all,origin},async p=>{
  await p.api.refresh();assert.equal(count(p,'tcg_is_admin'),0);assert.equal(p.$('site-account-dcg-admin-link'),null);
  assert.equal(p.$('site-account-admin-login'),null);
});

scenario('Twitch OAuth remains separate from dedicated Admin login',{rights:all},async p=>{
  await p.api.refresh();await p.api.signIn();const oauth=p.calls.find(c=>c.name==='oauth').args;
  assert.equal(oauth.provider,'twitch');assert.match(oauth.options.scopes,/user:read:moderated_channels/);
  assert.equal(oauth.options.skipBrowserRedirect,undefined);
  assert.equal(p.$('site-account-menu').querySelector('a[href*="admin-auth"]'),null);
});

scenario('Twitch OAuth can use a reserved tab and keeps the return route there',{user:null},async p=>{
  p.w.history.replaceState(null,'','#tcg');
  const returnKey='deadelustv.site.oauth-return.v1';
  const saved=new Map(),destinations=[];
  const authUrl='https://supabase.deadelustv.com/auth/v1/authorize?provider=twitch';
  const target={sessionStorage:{setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)},
    location:{replace:value=>destinations.push(value)}};
  p.handlers.oauth=()=>({data:{url:authUrl},error:null});
  await p.api.signIn({target});
  assert.equal(p.calls.find(c=>c.name==='oauth').args.options.skipBrowserRedirect,true);
  assert.equal(JSON.parse(saved.get(returnKey)).hash,'#tcg');
  assert.equal(p.w.sessionStorage.getItem(returnKey),null);
  assert.deepEqual(destinations,[authUrl]);
  p.handlers.oauth=()=>({data:{url:'https://example.test/auth/v1/authorize'},error:null});
  assert.equal(await p.api.signIn({target}),false);
  assert.deepEqual(destinations,[authUrl]);
  assert.equal(saved.has(returnKey),false);
});

scenario('an account change first discovered by getSession also invalidates the old cache',{rights:all},async p=>{
  await p.api.refresh();p.openNews();await tick();p.rights({});p.silentChange('bob');
  await p.api.refresh();assert.equal(p.api.userId,'bob');assert.equal(visible(p,'news'),false);
  assert.equal(p.$('phasma-news-editor-link').hidden,true);
});

scenario('an old getUser response cannot replace the new verified identity',{rights:all},async p=>{
  const wait=deferred();p.handlers.user=item=>item.user==='alice'?wait.promise:{data:{user:{id:item.user,user_metadata:{}}}};
  const old=p.api.refresh();await tick();p.change('bob');p.rights({});await p.advance(0);
  assert.equal(p.api.userId,'bob');wait.resolve({data:{user:{id:'alice'}}});await old;
  assert.equal(p.api.userId,'bob');assert.equal(visible(p,'news'),false);
});

scenario('Crew expiry is enforced even when browser timers have been suspended',{rights:{...all,crewTTL:1000}},async p=>{
  await p.api.refresh();p.jump(2000);p.handlers['crew:status']=()=>new Promise(()=>{});
  p.click();assert.equal(visible(p,'crew'),false);
  await tick();await p.advance(15000);assert.equal(visible(p,'crew'),false);
});

scenario('a Crew lease with no valid expiry is rejected rather than reused',{rights:all},async p=>{
  await p.api.refresh();p.handlers['crew:session']=()=>({role:'admin',session:{access_token:'FICTION'},expires_at:null});
  await assert.rejects(p.api.getCrewAccess({action:'session'}),/crew_expired/);
});

scenario('the 15-second display deadline includes identity verification and all services',{rights:all},async p=>{
  await p.api.refresh();const identity=deferred(),permission=deferred();
  p.handlers.user=()=>identity.promise;p.handlers.phasmo_news_editors=()=>permission.promise;
  const pending=p.api.refresh();await tick();await p.advance(10000);
  identity.resolve({data:{user:{id:'alice',user_metadata:{}}}});await tick();assert.equal(visible(p,'news'),true);
  await p.advance(5000);await pending;assert.equal(visible(p,'news'),false);assert.equal(visible(p,'journal'),true);
  permission.resolve({data:{enabled:true}});await tick();assert.equal(visible(p,'news'),false);
});

scenario('a Crew lease arriving after account change is rejected and never enters the new cache',{rights:all},async p=>{
  await p.api.refresh();const wait=deferred();
  p.handlers['crew:session']=item=>item.user==='alice'?wait.promise:{role:'helper',expires_at:new Date(p.now+300000).toISOString(),session:{access_token:'FICTION_BOB'}};
  const old=p.api.getCrewAccess({action:'session'});const rejected=assert.rejects(old,/session_changed/);await tick();
  p.change('bob');await p.advance(0);
  wait.resolve({role:'admin',expires_at:new Date(p.now+300000).toISOString(),session:{access_token:'FICTION_ALICE'}});await rejected;
  const result=await p.api.getCrewAccess({action:'session'});assert.equal(result.session.access_token,'FICTION_BOB');
  assert.equal(count(p,'crew:session'),2);
});

scenario('Crew discovers an unannounced identity change and clears every old shortcut',{rights:all},async p=>{
  await p.api.refresh();const wait=deferred();p.handlers['crew:session']=()=>wait.promise;
  const pending=p.api.getCrewAccess({action:'session'}),rejected=assert.rejects(pending,/session_changed/);await tick();
  p.silentChange('bob');wait.resolve({role:'admin',expires_at:new Date(p.now+300000).toISOString(),session:{access_token:'FICTION_ALICE'}});
  await rejected;assert.equal(p.api.userId,null);
  for(const kind of ['news','journal','crew'])assert.equal(visible(p,kind),false);
});

scenario('successive failed retries cannot renew the 15-second stale allowance',{rights:all},async p=>{
  await p.api.refresh();p.click();p.handlers.phasmo_news_editors=()=>new Promise(()=>{});
  await p.advance(60000);assert.equal(visible(p,'news'),true);
  await p.advance(15000);assert.equal(visible(p,'news'),false);
  for(let i=0;i<4;i++){
    const pending=p.api.refresh();await tick();p.click();p.click();
    assert.equal(visible(p,'news'),false);await p.advance(15000);await pending;
    assert.equal(visible(p,'news'),false);
  }
});

scenario('repeated auth events cannot restart the stale deadline of an unverified permission',{rights:all},async p=>{
  await p.api.refresh();p.click();p.handlers.phasmo_news_editors=()=>new Promise(()=>{});
  await p.advance(60000);
  for(let i=0;i<4;i++){
    p.expireIn(3600000);await p.advance(0);await p.advance(5000);
    if(p.now>=Date.parse('2026-12-02T12:01:15Z'))assert.equal(visible(p,'news'),false);
  }
  assert.equal(visible(p,'news'),false);
  delete p.handlers.phasmo_news_editors;
  const pending=p.api.refresh();await p.advance(15000);await pending;
  assert.equal(visible(p,'news'),false);
  await p.api.refresh();assert.equal(visible(p,'news'),true);
});

scenario('01A: ten closed minutes perform no periodic permission or identity check',{rights:all},async p=>{
  await p.api.refresh();const permissions=p.permissionsCount(),users=count(p,'user');
  await p.advance(600000);
  assert.equal(p.$('site-account-menu').hidden,true);
  assert.equal(p.permissionsCount()-permissions,0);assert.equal(count(p,'user')-users,0);
  assert.equal(p.api.userId,'alice');
});

scenario('01A: reopening an expired cache starts exactly one shared revalidation',{rights:all},async p=>{
  await p.api.refresh();await p.advance(600000);
  const permissions=p.permissionsCount(),users=count(p,'user'),wait=deferred();
  p.handlers.phasmo_news_editors=()=>wait.promise;p.click();
  const pending=p.api.ensureDisplayPermissions();
  for(let i=0;i<10;i++)assert.equal(p.api.ensureDisplayPermissions(),pending);
  await tick();assert.equal(p.permissionsCount()-permissions,5);assert.equal(count(p,'user')-users,1);
  wait.resolve({data:{enabled:true}});await pending;
});

for(const event of ['pointerenter','focus']){
  scenario(event+' revalidates expired permissions once without opening the menu',{rights:all},async p=>{
    await p.api.refresh();
    await p.advance(60000);
    const toggle=p.$('site-account-toggle'), menu=p.$('site-account-menu');
    const permissions=p.permissionsCount(), users=count(p,'user'), wait=deferred();
    p.handlers.phasmo_news_editors=()=>wait.promise;

    if(event==='focus')toggle.focus();
    else pointer(p,toggle,event);
    await tick();
    assert.equal(menu.hidden,true);
    assert.equal(toggle.getAttribute('aria-expanded'),'false');
    assert.equal(count(p,'user')-users,1);
    assert.equal(p.permissionsCount()-permissions,5);

    p.click();
    assert.equal(menu.hidden,false);
    assert.equal(toggle.getAttribute('aria-expanded'),'true');
    wait.resolve({data:{enabled:true}});
    await tick();
    assert.equal(visible(p,'news'),true);
    assert.equal(count(p,'user')-users,1);
    assert.equal(p.permissionsCount()-permissions,5);
  });
}

scenario('only clicking opens the menu and returning to either surface resets the 500 ms delay',{rights:all},async p=>{
  await p.api.refresh();
  const toggle=p.$('site-account-toggle'),menu=p.$('site-account-menu'),calls=p.calls.length;
  pointer(p,toggle,'pointerenter');
  await p.advance(600);
  assert.equal(menu.hidden,true);
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  p.click();
  assert.equal(menu.hidden,false);
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  assert.equal(p.w.document.activeElement,p.w.document.body);
  for(const [from,to] of [[toggle,menu],[menu,toggle]]){
    pointer(p,from,'pointerleave');
    await p.advance(499);
    assert.equal(menu.hidden,false);
    pointer(p,to,'pointerenter');
    await p.advance(600);
    assert.equal(menu.hidden,false);
  }
  pointer(p,toggle,'pointerleave');
  await p.advance(499);
  assert.equal(menu.hidden,false);
  await p.advance(1);
  assert.equal(menu.hidden,true);
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert.equal(p.calls.length,calls);
});

scenario('only a new click can reverse the closing transition without a stale hide',{rights:all},async p=>{
  await p.api.refresh();
  const toggle=p.$('site-account-toggle'),menu=p.$('site-account-menu');
  let transitions=[];
  menu.getAnimations=()=>transitions;
  p.click();
  for(const area of [menu,toggle]){
    const fade=deferred();
    transitions=[{finished:fade.promise}];
    pointer(p,area===menu?toggle:menu,'pointerleave');
    await p.advance(500);
    assert.equal(menu.hidden,false);
    assert.equal(toggle.getAttribute('aria-expanded'),'false');
    assert.equal(p.$('site-account-session').inert,true);

    pointer(p,area,'pointerenter');
    assert.equal(toggle.getAttribute('aria-expanded'),'false');
    assert.equal(menu.classList.contains('is-closing'),true);
    assert.equal(p.$('site-account-session').inert,true);
    p.click();
    transitions=[];
    fade.reject(new Error('Transition reversed'));
    await tick();
    assert.equal(menu.hidden,false);
    assert.equal(menu.classList.contains('is-closing'),false);
    assert.equal(toggle.getAttribute('aria-expanded'),'true');
    assert.equal(p.$('site-account-session').inert,false);
  }

  const fade=deferred();
  transitions=[{finished:fade.promise}];
  pointer(p,toggle,'pointerleave');
  await p.advance(500);
  assert.equal(menu.hidden,false);
  transitions=[];
  fade.resolve();
  await tick();
  assert.equal(menu.hidden,true);
  assert.equal(p.created,1);
});

scenario('touch stays click-driven and Escape clears the mouse timer before a keyboard reopen',{rights:all},async p=>{
  await p.api.refresh();
  const toggle=p.$('site-account-toggle'),menu=p.$('site-account-menu');
  pointer(p,toggle,'pointerenter','touch');
  assert.equal(menu.hidden,true);
  p.click();
  pointer(p,toggle,'pointerleave','touch');
  await p.advance(600);
  assert.equal(menu.hidden,false);
  pointer(p,toggle,'pointerleave');
  p.w.document.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Escape'}));
  assert.equal(menu.hidden,true);
  assert.equal(p.w.document.activeElement,toggle);
  p.click();
  await p.advance(600);
  assert.equal(menu.hidden,false);
  p.w.document.body.click();
  assert.equal(menu.hidden,true);
});

scenario('keyboard focus inside the panel survives mouse exit until focus leaves the account',{rights:all},async p=>{
  await p.api.refresh();
  const menu=p.$('site-account-menu');
  p.click();
  p.$('site-account-manage').click();
  pointer(p,menu,'pointerleave');
  p.w.document.activeElement.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Tab',bubbles:true}));
  p.$('site-account-news-link').focus();
  await p.advance(600);
  assert.equal(menu.hidden,false);
  p.w.document.querySelector('.site-header .brand').focus();
  assert.equal(menu.hidden,true);
});

scenario('01A: an open menu revalidates at expiry; closing it stops display renewal',{rights:all},async p=>{
  await p.api.refresh();p.click();const avatar=p.$('site-account-toggle').querySelector('img');
  await p.advance(60000);assert.equal(p.permissionsCount(),10);assert.equal(count(p,'user'),2);
  assert.equal(p.$('site-account-toggle').querySelector('img'),avatar);assert.equal(visible(p,'news'),true);
  p.click();await p.advance(120000);assert.equal(p.permissionsCount(),10);assert.equal(count(p,'user'),2);
});

scenario('01A: News alone revalidates; closed News and hidden News pages do not',{rights:all},async p=>{
  await p.api.refresh();p.openNews();await tick();assert.equal(p.$('site-account-menu').hidden,true);
  await p.advance(60000);assert.equal(p.permissionsCount(),10);
  p.newsPage(false);await tick();await p.advance(120000);assert.equal(p.permissionsCount(),10);
  p.newsPage(true);await tick();assert.equal(p.permissionsCount(),15);
  p.openNews(false);await tick();await p.advance(120000);assert.equal(p.permissionsCount(),15);
});

scenario('01A: session expiry remains active throughout closed inactivity',{rights:all},async p=>{
  await p.api.refresh();p.expireIn(120000);await p.advance(0);
  const permissions=p.permissionsCount(),users=count(p,'user');await p.advance(600000);
  assert.equal(p.api.userId,null);assert.equal(p.permissionsCount(),permissions);assert.equal(count(p,'user'),users);
  for(const name of ['news','journal','crew'])assert.equal(visible(p,name),false);
});

scenario('01A: visibility resume enforces expired safety deadlines without closed-interface requests',{rights:all},async p=>{
  await p.api.refresh();p.visibility('hidden');p.jump(80000);p.visibility('visible');await tick();
  assert.equal(visible(p,'news'),false);assert.equal(p.permissionsCount(),5);assert.equal(count(p,'user'),1);
  p.click();await tick();assert.equal(p.permissionsCount(),10);assert.equal(visible(p,'news'),true);
});

scenario('01A: repeated SIGNED_IN for unchanged credentials does not refresh closed interfaces',{rights:all},async p=>{
  await p.api.refresh();
  for(let i=0;i<10;i++)p.signedIn();await p.advance(0);
  assert.equal(p.permissionsCount(),5);assert.equal(count(p,'user'),1);
  await p.advance(600000);for(let i=0;i<10;i++)p.signedIn();await p.advance(0);
  assert.equal(p.permissionsCount(),5);assert.equal(count(p,'user'),1);
  p.click();await tick();for(let i=0;i<10;i++)p.signedIn();await p.advance(0);
  assert.equal(p.permissionsCount(),10);assert.equal(count(p,'user'),2);
});

scenario('01A: SIGNED_IN with changed credentials and explicit refresh still revalidate',{rights:all},async p=>{
  await p.api.refresh();p.signedIn({rotateToken:true});await p.advance(0);
  assert.equal(p.permissionsCount(),10);assert.equal(count(p,'user'),2);
  await p.api.refresh();assert.equal(p.permissionsCount(),15);assert.equal(count(p,'user'),3);
});

scenario('01B: suspended Crew expiry hides first, requests once and restores only after a positive response',{rights:{...all,crewTTL:1000}},async p=>{
  await p.api.refresh();p.jump(2000);const wait=deferred();p.handlers['crew:status']=()=>wait.promise;
  const pending=p.api.ensureDisplayPermissions();assert.equal(visible(p,'crew'),false);
  for(let i=0;i<10;i++)assert.equal(p.api.ensureDisplayPermissions(),pending);
  await tick();assert.equal(count(p,'crew:status'),2);assert.equal(visible(p,'crew'),false);
  wait.resolve({role:'helper',expires_at:new Date(p.now+300000).toISOString()});await pending;
  assert.equal(visible(p,'crew'),true);assert.equal(p.$('site-account-crew-link').hash,'#crewmongus/entry');
});

scenario('01B: closed Crew expiry stays local and reopening restores a freshly verified status',{rights:{...all,crewTTL:1000}},async p=>{
  await p.api.refresh();await p.advance(2000);assert.equal(visible(p,'crew'),false);
  assert.equal(count(p,'crew:status'),1);
  p.rights(all);p.click();await tick();assert.equal(count(p,'crew:status'),2);assert.equal(visible(p,'crew'),true);
});

scenario('01B: Crew expiry during an unrelated in-flight check queues one fresh status after it settles',{rights:{...all,crewTTL:1000}},async p=>{
  const wait=deferred();p.handlers.phasmo_news_editors=()=>wait.promise;
  const pending=p.api.refresh();p.click();await tick();assert.equal(visible(p,'crew'),true);
  await p.advance(2000);assert.equal(visible(p,'crew'),false);assert.equal(count(p,'crew:status'),1);
  delete p.handlers.phasmo_news_editors;wait.resolve({data:{enabled:true}});await pending;await p.advance(0);
  assert.equal(count(p,'crew:status'),2);assert.equal(visible(p,'crew'),true);
});
