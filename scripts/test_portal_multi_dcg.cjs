'use strict';const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');const{page,read,ids,tick,until}=require('./helpers/portal-dcg-dom.cjs');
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
test('broker preserves DCG, collection and filter without putting credentials in URLs',async()=>{const s=page({hash:'#phasmophobia'});try{const child=await s.w.DCGSession.openGame(ids.b,'catalogue',{collection:ids.ownerB,possession:'owned'}),url=new URL(child.location.href),p=new URLSearchParams(url.hash.split('?')[1]);assert.equal(url.origin,'https://tcg.yekelle-boulet.workers.dev');assert.equal(p.get('dcg'),ids.b);assert.equal(p.get('collection'),ids.ownerB);assert.equal(p.get('possession'),'owned');assert.match(p.get('portal_bridge'),/^[0-9a-f-]{36}$/);assert.doesNotMatch(url.href,/FICTITIOUS_ACCESS|NEVER_TRANSFER_THIS|access_token|refresh_token/);}finally{s.close();}});
test('broker requires exact origin, window, nonce and DCG; only an access token is transferred',async()=>{const s=page({hash:'#phasmophobia'});try{const child=await s.w.DCGSession.openGame(ids.a),nonce=new URLSearchParams(new URL(child.location.href).hash.split('?')[1]).get('portal_bridge');const send=(overrides={},source=child,origin='https://tcg.yekelle-boulet.workers.dev')=>{const e=new s.w.MessageEvent('message',{origin,data:{kind:'dcg-session-request',nonce,dcg:ids.a,request:crypto.randomUUID(),action:'read',...overrides}});Object.defineProperty(e,'source',{value:source});s.w.dispatchEvent(e);};send({},child,'https://foreign.invalid');send({},{});send({nonce:ids.ownerB});send({dcg:ids.b});await tick();assert.equal(child.messages.length,0);send();await tick();assert.equal(child.messages.length,1);assert.equal(child.messages[0].origin,'https://tcg.yekelle-boulet.workers.dev');assert.equal(child.messages[0].value.session.access_token,(await s.raw.auth.getSession()).data.session.access_token);assert.doesNotMatch(JSON.stringify(child.messages),/NEVER_TRANSFER_THIS|refresh_token/);await s.auth(ids.onlyA);const count=child.messages.length;send();await tick();assert.equal(child.messages.length,count);}finally{s.close();}});
test('direct scoped game URL and foreign local origins fail closed before regular Auth',async()=>{const {JSDOM}=require('jsdom');for(const href of ['https://tcg.yekelle-boulet.workers.dev/#/boosters?dcg='+ids.a,'https://tcg.yekelle-boulet.workers.dev/#/streamer']){const d=new JSDOM('',{url:href,runScripts:'outside-only'});try{d.window.eval(read('public/modules/dcg/portal-session.js'));await assert.rejects(d.window.DCGSession.connectGame(),/portail/);}finally{d.window.close();}}const d=new JSDOM('',{url:'http://127.0.0.1:3000',runScripts:'outside-only'});try{d.window.DCG_LOCAL_ORIGINS={site:'https://foreign.invalid',game:'http://127.0.0.1:3001'};assert.throws(()=>d.window.eval(read('public/modules/dcg/portal-session.js')),/locales/);}finally{d.window.close();}});
test('Streamer button uses the portal session without preselecting a community', async () => {
  const s = page();
  try {
    const button = s.d.querySelector('[data-portal-streamer]');
    await until(()=>!button.hidden);
    assert.equal(button.tagName, 'BUTTON');
    button.click();
    await tick();
    const url = new URL(s.windows[0].location.href);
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
   assert.equal(label.textContent,launched?'Mon DCG':'Je suis Streamer');
   label.click();
   await until(()=>s.windows[0]?.location.href.includes('#/'));
   const [route,query]=new URL(s.windows[0].location.href).hash.split('?');
   const params=new URLSearchParams(query);
   assert.equal(route,launched?'#/boosters':'#/streamer');
   assert.equal(params.get('chaine'),launched?'k7m2p4':null);
   assert.equal(params.get('commencer'),launched?null:'1');
   assert.equal(s.signed,0);
   await s.auth(null);
   assert.equal(label.textContent,'Je suis Streamer');
   assert.equal(s.d.querySelector('[data-portal-viewer]').hidden,false);
  }finally{s.close();}
 }
});

test('Twitch returns to the reserved Streamer tab and opens the game without another click', async () => {
  let target;
  const s = page({user:null,onSignIn:options=>{target=options.target;}});
  let returning;
  try {
    const button = s.d.querySelector('[data-portal-streamer]');
    button.click();
    await tick();
    assert.equal(s.signed, 1);
    assert.equal(s.windows.length, 1);
    assert.equal(target, s.windows[0]);
    assert.equal(s.w.sessionStorage.getItem('dcg-viewer-directory-until'),null);
    assert.equal(await s.w.DCGSession.completeStreamerLogin({}, ids.ownerA),false);
    await s.auth(ids.ownerA);
    returning=page({
      user:ids.ownerA,
      search:'?code=fictitious',
      sessionStorage:Object.fromEntries(target.sessionStorage),
      opener:{DCGSession:{completeStreamerLogin(tab,actor){
        assert.equal(tab,returning.w);
        return s.w.DCGSession.completeStreamerLogin(target,actor);
      }}}
    });
    await until(()=>target.location.href.includes('#/streamer'));
    assert.equal(new URLSearchParams(new URL(target.location.href).hash.split('?')[1]).get('commencer'),'1');
    assert.equal(s.windows.length,1);
    assert.equal(returning.windows.length,0);
    assert.equal(returning.w.sessionStorage.getItem('dcg:streamer-login-until'),null);
    const [{actor,dcg}]=JSON.parse(s.w.sessionStorage.getItem('dcg:portal-approved-windows'));
    assert.equal(actor,ids.ownerA);
    assert.equal(dcg,null);
    assert.equal(await s.w.DCGSession.completeStreamerLogin(target,ids.ownerA),false);
  } finally { returning?.close(); s.close(); }
});

test('an anonymous Streamer can resume manually when the browser blocks the reserved tab', async () => {
  const s = page({user:null});
  try {
    const open=s.w.open;
    s.w.open=()=>null;
    const button = s.d.querySelector('[data-portal-streamer]');
    button.click();
    await tick();
    assert.equal(s.signed, 1);
    assert.equal(s.windows.length, 0);
    assert.ok(Number(s.w.sessionStorage.getItem('dcg-streamer-entry-until')) > Date.now());
    s.w.open=open;
    await s.auth(ids.shared);
    await s.go('#tcg');
    const label = s.d.querySelector('[data-portal-streamer-label]');
    assert.match(label.textContent, /Continuer/);
    label.click();
    await tick();
    assert.equal(s.windows.length, 1);
    assert.equal(s.w.sessionStorage.getItem('dcg-streamer-entry-until'), null);
  } finally { s.close(); }
});

test('a Streamer login with a different opener account leaves the game closed',async()=>{
 const s=page({user:null});
 try{
  s.d.querySelector('[data-portal-streamer]').click();
  await tick();
  const [tab]=s.windows;
  await s.auth(ids.ownerB);
  await assert.rejects(s.w.DCGSession.completeStreamerLogin(tab,ids.ownerA),/Reconnecte-toi/);
  assert.equal(tab.location.href,'about:blank');
  assert.equal(tab.closed,false);
  assert.equal(s.w.sessionStorage.getItem('dcg:portal-approved-windows'),'[]');
 }finally{s.close();}
});

test('a blocked Streamer popup can be retried without losing the intent', async () => {
  const s = page();
  try {
    await until(()=>!s.d.querySelector('[data-portal-streamer]').hidden);
    const open = s.w.open;
    const click = () => s.d.querySelector('[data-portal-streamer]').click();
    s.w.open = () => null;
    click();
    await tick();
    assert.match(s.d.querySelector('[data-portal-streamer-status]').textContent, /nouvel onglet/);
    s.w.open = open;
    click();
    await tick();
    assert.equal(s.windows.length, 1);
    assert.equal(s.d.querySelector('[data-portal-streamer-status]').hidden, true);
  } finally { s.close(); }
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

test('Pages has neither a blocking Function nor a portal dependency installation hook', () => {
  const { existsSync } = require('node:fs');
  const path = require('node:path');
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(Object.hasOwn(pkg.scripts, 'preinstall'), false);
  assert.equal(Object.hasOwn(lock.packages[''], 'hasInstallScript'), false);
  assert.deepEqual(pkg.devDependencies, lock.packages[''].devDependencies);
  for (const file of ['functions/api/dcg-publication-hold.js', 'public/package.json', 'public/package-lock.json']) {
    assert.equal(existsSync(path.join(__dirname, '..', file)), false, file);
  }
  assert.equal(existsSync(path.join(__dirname, '../functions/api/dcg-live-status.js')), true);
});
