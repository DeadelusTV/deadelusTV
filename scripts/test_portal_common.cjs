'use strict';const test=require('node:test'),assert=require('node:assert/strict');const{page,ids,codes,tick,until}=require('./helpers/portal-dcg-dom.cjs');
const formSubmit=(s,f)=>f.dispatchEvent(new s.w.Event('submit',{bubbles:true,cancelable:true}));

test('only a published catalogue reveals common links, without consulting private wallets',async()=>{
 for(const scenario of ['empty','published','offline']){
  let finish
  const s=page({hash:'#tcg/regles',user:null,rpc:(n,a,normal)=>n==='tcg_common_catalogue'
   ?new Promise(resolve=>{finish=()=>resolve(scenario==='published'?normal(n,a):scenario==='empty'?{data:[]}:{error:Error('offline')})})
   :normal(n,a)})
  try{
   await until(()=>finish)
   const visible=()=>s.d.querySelectorAll('[data-common-link]:not([hidden])').length
   assert.equal(visible(),0)
   finish();await tick()
   assert.equal(visible(),scenario==='published'?2:0)
   assert.equal(s.d.querySelector('[data-common-placeholder]').hidden,scenario==='published')
   assert.ok(!s.calls.some(c=>c.name==='tcg_common'||c.args?.p_rpc==='tcg_my_dust'))
   assert.equal(s.d.querySelector('.dcg-portal-nav [aria-current]').textContent,'Règles du jeu')
  }finally{s.close()}
 }
})
test('an empty catalogue hides the profile shortcut while saved direct links still work',async()=>{
 let published=false
 const s=page({hash:'#tcg/mon-compte/constellations',rpc:(n,a,normal)=>n==='tcg_common_catalogue'&&!published?{data:[]}:normal(n,a)})
 try{
  await until(()=>s.d.querySelector('.portal-account-space'))
  await tick()
  assert.equal(s.d.querySelectorAll('[data-common-link]:not([hidden])').length,0)
  assert.equal(s.calls.filter(c=>c.name==='tcg_common_catalogue').length,1)
  await s.go('#tcg/collections-communes')
  await until(()=>s.d.querySelector('[data-common-root] .portal-heading'))
  assert.equal(s.d.querySelector('.dcg-portal-nav [data-common-link]').hidden,true)
  published=true
  await s.go('#tcg')
  assert.doesNotMatch(s.d.querySelector('#dcg-annuaire').textContent,/Retrouve les communautés où tu joues/)
  await s.go('#tcg/collections-communes')
  await until(()=>s.d.querySelector('[data-common-purchase]'))
  assert.equal(s.d.querySelector('.dcg-portal-nav [data-common-link]').hidden,false)
 }finally{s.close()}
})

test('empty, not launched and failed common wallets never leave an empty selector or a loading message',async()=>{
 for(const scenario of ['empty','preparation','error']){
  const s=page({hash:'#tcg/collections-communes',memberships:scenario==='empty'?[]:[{dcg_id:ids.a,display_name:'Test',broadcaster_id:'123',launched:false}],
   rpc:(n,a,normal)=>scenario==='error'&&n==='tcg_common'?{error:Error('offline')}:normal(n,a)})
  try{
   await until(()=>s.d.querySelector('[data-common-purchase]'))
   const root=s.d.querySelector('[data-common-root]')
   assert.equal(root.querySelector('select[name="dcg"]'),null)
   assert.doesNotMatch(root.textContent,/Lecture du solde|Les soldes des DCG restent séparés/)
   assert.match(root.textContent,scenario==='empty'?/Rejoins un DCG/:scenario==='error'?/Impossible de charger/:/lancement/)
   if(scenario==='error')assert.doesNotMatch(root.textContent,/Rejoins un DCG/)
   if(scenario==='preparation')assert.ok(root.querySelector('[data-common-find]').disabled)
  }finally{s.close()}
 }
})
test('common trades exclude reserved copies, explain empty results and discard obsolete responses',async()=>{
 const mine={id:ids.a,rarity:3,display:{name:'A',rarity_level:3}}
 let release
 const s=page({hash:'#tcg/collections-communes',rpc:async(n,a,normal)=>{
  if(n==='tcg_common'&&a.p_action==='trade_options'){
   if(a.p_payload.search==='old')await new Promise(r=>release=r)
   return {data:{actor_id:ids.shared,items:a.p_payload.search==='zero'?[]:[{display_name:'fictif',display:{name:'B'}}]}}
  }
  const r=await normal(n,a)
  if(n==='tcg_common'&&a.p_action==='state'){
   r.data.copies=[mine,{...mine,id:ids.b}];r.data.trades=[{mine:ids.b,theirs:ids.admin}]
  }
  return r
 }})
 try{
  await until(()=>s.d.querySelector('[data-common-find]'))
  const form=s.d.querySelector('[data-common-trade]'),find=form.querySelector('[data-common-find]')
  const type=v=>{form.elements.search.value=v;form.elements.search.dispatchEvent(new s.w.Event('input',{bubbles:true}))}
  assert.equal(form.elements.mine.options.length,1)
  type('a');assert.ok(find.disabled)
  type('old');find.click();await until(()=>release)
  type('zero');find.click();await until(()=>form.textContent.includes('Aucune carte disponible'))
  release();await tick();assert.ok(form.elements.peer.disabled)
  type('ok');find.click();await until(()=>!form.elements.peer.disabled)
  type('new');assert.ok(form.elements.peer.disabled)
 }finally{s.close()}
})

test('common booster links retain the booster with the wallet short code',async()=>{
 const s=page({hash:'#tcg/collections-communes',rpc:(name,args,normal)=>name==='tcg_common'&&args.p_action==='state'
  ?{data:{actor_id:ids.shared,boosters:[{wallet_dcg:ids.b,id:ids.ownerB}],copies:[],trades:[],ballots:[]},error:null}:normal(name,args)});
 try{
  await until(()=>s.d.querySelector('[data-common-root] a[href*="#/communes"]'));
  const url=new URL(s.d.querySelector('[data-common-root] a[href*="#/communes"]').href);
  const params=new URLSearchParams(url.hash.split('?')[1]);
  assert.equal(params.get('chaine'),codes.b);
  assert.equal(params.get('dcg'),null);
  assert.equal(params.get('booster'),ids.ownerB);
 }finally{s.close();}
});
test('common shop shows separate named wallets and exact selected balance',async()=>{const s=page({hash:'#tcg/collections-communes'});try{await until(()=>s.d.querySelector('[data-common-purchase]'));const f=s.d.querySelector('[data-common-purchase]');await until(()=>f.querySelector('[data-common-wallet]').textContent.includes('200'));f.elements.dcg.value=ids.b;f.elements.dcg.dispatchEvent(new s.w.Event('change',{bubbles:true}));await until(()=>f.querySelector('[data-common-wallet]').textContent.includes('300'));f.elements.quantity.value='3';f.elements.quantity.dispatchEvent(new s.w.Event('change',{bubbles:true}));assert.match(f.querySelector('[data-common-cost]').textContent,/15/);assert.doesNotMatch(f.querySelector('[data-common-wallet]').textContent,/500/);}finally{s.close();}});
test('double click submits one purchase with explicit price, version and wallet',async()=>{let release;const s=page({hash:'#tcg/collections-communes',rpc:(n,a,normal)=>n==='tcg_common'&&a.p_action==='purchase'?new Promise(r=>release=()=>r({data:{actor_id:ids.shared,booster_ids:[ids.a]},error:null})):normal(n,a)});try{await until(()=>s.d.querySelector('[data-common-purchase]'));const f=s.d.querySelector('[data-common-purchase]');f.elements.dcg.value=ids.b;formSubmit(s,f);formSubmit(s,f);await until(()=>release);const calls=s.calls.filter(c=>c.name==='tcg_common'&&c.args.p_action==='purchase');assert.equal(calls.length,1);assert.equal(calls[0].args.p_payload.dcg_id,ids.b);assert.equal(calls[0].args.p_payload.confirmed_price,5);assert.equal(calls[0].args.p_payload.version,s.offer.version);assert.match(calls[0].args.p_payload.request_id,/^[0-9a-f-]{36}$/);release();await tick();assert.equal(s.d.querySelector('[data-common-purchase] button').disabled,false);}finally{s.close();}});
test('lost purchase response is resumed with the original request and exact payload',async()=>{let fail=true;const s=page({hash:'#tcg/collections-communes',rpc:(n,a,normal)=>n==='tcg_common'&&a.p_action==='purchase'?(fail?Promise.reject(Error('Network response lost')):Promise.resolve({data:{actor_id:ids.shared,booster_ids:[ids.a]},error:null})):normal(n,a)});try{await until(()=>s.d.querySelector('[data-common-purchase]'));formSubmit(s,s.d.querySelector('[data-common-purchase]'));await until(()=>s.d.querySelector('[data-common-resume="purchase"]'));const before=s.calls.find(c=>c.name==='tcg_common'&&c.args.p_action==='purchase').args.p_payload;fail=false;s.d.querySelector('[data-common-resume="purchase"]').click();await tick();const after=s.calls.filter(c=>c.name==='tcg_common'&&c.args.p_action==='purchase').at(-1).args.p_payload;assert.deepEqual(JSON.parse(JSON.stringify(after)),JSON.parse(JSON.stringify(before)));assert.equal(s.d.querySelector('[data-common-resume="purchase"]'),null);}finally{s.close();}});
test('a definitive SQL refusal can be corrected without trapping a new request',async()=>{const s=page({hash:'#tcg/collections-communes',rpc:(n,a,normal)=>n==='tcg_common'&&a.p_action==='purchase'?{data:null,error:{code:'P0001',message:'Insufficient selected wallet'}}:normal(n,a)});try{await until(()=>s.d.querySelector('[data-common-purchase]'));formSubmit(s,s.d.querySelector('[data-common-purchase]'));await until(()=>s.d.querySelector('[role="alert"]'));assert.equal(s.d.querySelector('[data-common-resume="purchase"]'),null);assert.equal(s.d.querySelector('[data-common-purchase] button').disabled,false);}finally{s.close();}});
test('Viewer cannot vote or see central editor; Streamer can vote without Admin',async()=>{for(const user of [ids.shared,ids.ownerA]){const s=page({hash:'#tcg/collections-communes',user});try{await until(()=>s.d.querySelector('[data-common-vote]'));assert.equal(s.d.querySelector('[data-common-vote] button').disabled,user===ids.shared);assert.equal(s.d.querySelector('[data-common-admin]'),null);assert.match(s.d.querySelector('[data-common-vote]').textContent,/voix définitive/);assert.match(s.d.querySelector('[data-common-vote]').textContent,/Univers commun/);assert.doesNotMatch(s.d.querySelector('[data-common-vote]').textContent,new RegExp(s.offer.id));}finally{s.close();}}});
test('account switch removes common cards and a late mutation cannot restore them',async()=>{let release;const s=page({hash:'#tcg/collections-communes',rpc:(n,a,normal)=>n==='tcg_common'&&a.p_action==='purchase'?new Promise(r=>release=r):normal(n,a)});try{await until(()=>s.d.querySelector('[data-common-purchase]'));formSubmit(s,s.d.querySelector('[data-common-purchase]'));await until(()=>release);await s.auth(null);release({data:{actor_id:ids.shared,booster_ids:[ids.a]},error:null});await tick();assert.equal(s.d.querySelector('[data-common-trade]'),null);assert.equal(s.d.querySelector('[data-common-purchase] button').disabled,true);assert.match(s.d.querySelector('[data-common-root]').textContent,/Connecte-toi/);}finally{s.close();}});
test('anonymous catalogue remains readable and cannot buy or vote',async()=>{const s=page({hash:'#tcg/collections-communes',user:null});try{await until(()=>s.d.querySelector('[data-common-purchase]'));assert.equal(s.d.querySelector('[data-common-purchase] button').disabled,true);assert.equal(s.d.querySelector('[data-common-vote]'),null);assert.ok(!s.calls.some(c=>c.name==='tcg_common'));}finally{s.close();}});
test('le portail ne charge ni l’éditeur central ni ses droits, même pour un compte habilité',async()=>{
 const calls=[];
 const s=page({hash:'#tcg/collections-communes',user:ids.admin,rpc:(n,a,normal)=>{calls.push(n);return normal(n,a);}});
 try{
  await until(()=>s.d.querySelector('[data-common-purchase]'));
  assert.ok(calls.includes('tcg_common_catalogue'));
  assert.ok(!calls.some(n=>n.startsWith('tcg_common_admin')));
  assert.equal(s.d.querySelector('[data-common-admin],a[href*="admin-collections"]'),null);
 }finally{s.close();}
});
