'use strict';const test=require('node:test'),assert=require('node:assert/strict');const{page,read,ids,codes,rows,tick,until}=require('./helpers/portal-dcg-dom.cjs');
const item=(dcg=ids.a,extra={})=>({group_key:dcg+':one',quantity:2,display:{model_id:ids.onlyA,name:'Carte test',collection:'Viewers',rarity_level:3,finish:'normal',star_count:3,is_first:false,catalogue_number:3,...extra},space:rows.find(s=>s.dcg_id===dcg)});
test('tri et recherche vérifient le propriétaire et les liens visibles sans relire son annuaire',async()=>{
 const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item(ids.b),item(ids.b)]});
 try{
  await until(()=>s.d.querySelector('[data-profile-open]'));
  const sort=s.d.querySelector('[data-profile-sort]'),form=s.d.querySelector('[data-profile-search-form]');
  sort.value='number';sort.dispatchEvent(new s.w.Event('change',{bubbles:true}));
  await until(()=>!sort.disabled);
  form.querySelector('input').value='Carte';form.dispatchEvent(new s.w.Event('submit',{bubbles:true,cancelable:true}));
  await until(()=>!sort.disabled);
  assert.equal(s.calls.filter(x=>x.name==='tcg_portal_inventory').length,3);
  assert.equal(s.calls.filter(x=>x.args?.p_action==='memberships').length,0);
  const links=s.calls.filter(x=>x.name==='tcg_dcg_route_codes');
  assert.equal(links.length,3);for(const call of links)assert.deepEqual([...call.args.p_dcg_ids],[ids.b]);
  const c=await s.w.DCGPortal.client();
  await assert.rejects(c.inventory({},ids.admin),/Compte/);
  assert.equal(s.calls.filter(x=>x.name==='tcg_portal_inventory').length,3);
 }finally{s.close();}
});
test('la galerie vide distingue une panne des adhésions et une recherche sans résultat',async()=>{
 const s=page({hash:'#tcg/mon-compte/cartes',inventory:[],rpc:(n,a,normal)=>
  a.p_action==='memberships'?{error:Error('indisponible')}:normal(n,a)});
 try{
  await until(()=>s.d.querySelector('[data-profile-retry]'));
  assert.equal(s.d.querySelector('#dcg-profile-root [data-portal-search-open]'),null);
  const c=await s.w.DCGPortal.client();
  const result=await c.inventory({p_search:'inconnue',p_offset:0},ids.shared);
  assert.equal(result.data.total,0);
  assert.equal(s.calls.filter(x=>x.args.p_action==='memberships').length,1);
 }finally{s.close();}
});
test('une rotation de session pendant la résolution des liens ne publie aucune carte',async()=>{
 let release;
 const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item()],rpc:(n,a,normal)=>
  n==='tcg_dcg_route_codes'?new Promise(resolve=>{release=()=>resolve(normal(n,a))}):normal(n,a)});
 try{
  await until(()=>release);s.setToken('FICTITIOUS_ROTATION');release();
  await until(()=>s.d.querySelector('[data-profile-retry]'));
  assert.equal(s.d.querySelector('[data-profile-open]'),null);
 }finally{s.close();}
});
test('les effets visuels se chargent par trois et une déconnexion annule la suite',async()=>{
 const spaces=[ids.a,ids.b,ids.onlyA,ids.ownerA,ids.ownerB,ids.admin].map((dcg_id,i)=>({...rows[0],dcg_id,broadcaster_id:String(200+i)}));
 const pending=[];
 const s=page({hash:'#phasmophobia',memberships:spaces,rpc:(n,a,normal)=>{
  if(a.p_rpc!=='tcg_supporter_appearance')return normal(n,a);
  return new Promise(resolve=>pending.push(()=>resolve({error:Error('refus')})));
 }});
 try{
  s.w.eval(read('public/assets/supporter.js'));
  for(const row of spaces){
   const card=s.d.createElement('tcg-card');
   card.setAttribute('data-supporter-dcg',row.dcg_id);card.setAttribute('model-id',ids.a);
   s.d.body.append(card);s.w.TCGSupport.registerCard(card);
  }
  const task=s.w.TCGSupport.refresh();await until(()=>pending.length>=3);assert.equal(pending.length,3);
  await s.auth(null);
  for(const resolve of pending)resolve();
  await task;await tick();assert.equal(pending.length,3);
  assert.equal(s.d.querySelector('[supporter-active="true"]'),null);
 }finally{s.close();}
});
test('une galerie vide propose la recherche de streamer seulement sans DCG',async()=>{
 for(const memberships of [[],rows]){
  const s=page({hash:'#tcg/mon-compte/cartes',memberships,inventory:[]})
  try{
   await until(()=>s.d.querySelector('.portal-profile-empty'))
   const root=s.d.querySelector('#dcg-profile-root')
   assert.match(root.textContent,/Tu ne possèdes pas encore de carte/)
   assert.equal(root.querySelector('.portal-profile-filters,.portal-owned-count,.portal-owned-pages'),null)
   const open=root.querySelector('[data-portal-search-open]')
   assert.equal(!!open,!memberships.length)
   if(open){
    assert.ok(!s.calls.some(c=>c.name==='tcg_portal_directory'))
    open.click()
    await until(()=>s.d.querySelector('[data-portal-search-dialog][open] [data-portal-search-result]'))
    assert.ok(!s.calls.some(c=>c.args?.p_action==='join'))
   }
  }finally{s.close()}
 }
})
test('un échec de lecture ne propose pas de rejoindre un autre DCG',async()=>{
 const s=page({hash:'#tcg/mon-compte/cartes',rpc:(name,args,normal)=>name==='tcg_portal_inventory'?{error:Error('offline')}:normal(name,args)})
 try{
  await until(()=>s.d.querySelector('[data-profile-retry]'))
  assert.equal(s.d.querySelector('#dcg-profile-root [data-portal-search-open],.portal-profile-empty'),null)
 }finally{s.close()}
})
test('une recherche vide conserve le tri et peut être effacée',async()=>{
 const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item()],rpc:(name,args,normal)=>
  name==='tcg_portal_inventory'&&args.p_search?{data:{actor_id:ids.shared,items:[],total:0,total_copies:0,next_offset:null}}:normal(name,args)})
 try{
  await until(()=>s.d.querySelector('[data-profile-open]'))
  const sort=s.d.querySelector('[data-profile-sort]'),field=s.d.querySelector('[data-profile-search]')
  field.value='inconnue';sort.value='number'
  sort.dispatchEvent(new s.w.Event('change',{bubbles:true}))
  await until(()=>s.d.querySelector('[data-profile-reset]'))
  assert.equal(s.d.activeElement,sort)
  assert.equal(s.d.querySelector('[data-profile-search]').value,'inconnue')
  assert.equal(s.d.querySelector('.portal-owned-pages'),null)
  s.d.querySelector('[data-profile-reset]').click()
  await until(()=>s.d.querySelector('[data-profile-open]'))
  assert.equal(s.d.activeElement,field)
  assert.equal(field.value,'')
  assert.equal(sort.value,'number')
  assert.equal(s.calls.filter(c=>c.name==='tcg_portal_inventory').at(-1).args.p_search,'')
 }finally{s.close()}
})
test('une réponse tardive après un tri respecte la saisie et le focus',async()=>{
 let release
 const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item()],rpc:(name,args,normal)=>{
  if(name==='tcg_portal_inventory'&&args.p_direction==='desc')return new Promise(resolve=>{release=()=>resolve(normal(name,args))})
  return normal(name,args)
 }})
 try{
  await until(()=>s.d.querySelector('[data-profile-open]'))
  const field=s.d.querySelector('[data-profile-search]'),order=s.d.querySelector('[data-profile-direction]')
  order.value='desc';order.dispatchEvent(new s.w.Event('change',{bubbles:true}))
  await until(()=>release)
  field.focus();field.value='en cours';release()
  await until(()=>!order.disabled)
  assert.equal(s.d.activeElement,field)
  assert.equal(field.value,'en cours')
 }finally{s.close()}
})
test('pages suivante et précédente placent le focus sur la première carte après chargement',async()=>{
 const s=page({hash:'#tcg/mon-compte/cartes',rpc:(name,args,normal)=>{
  if(name!=='tcg_portal_inventory')return normal(name,args)
  const offset=args.p_offset,items=Array.from({length:24},(_,i)=>item(ids.a,{name:'Carte '+(offset+i+1)}))
  return {data:{actor_id:ids.shared,items,total:48,total_copies:96,next_offset:offset?null:24}}
 }})
 try{
  await until(()=>s.d.querySelector('[data-profile-open]'))
  let scrolls=0
  s.d.querySelector('.portal-owned-count').scrollIntoView=()=>scrolls++
  for(const [direction,n,idx] of [['next',25,2],['previous',1,1]]){
   s.d.querySelector('[data-profile-page="'+direction+'"]').click()
   await until(()=>s.d.querySelector('.portal-owned-count').textContent.startsWith('Page '+idx))
   assert.equal(s.d.activeElement,s.d.querySelector('[data-profile-open]'))
   assert.ok(s.d.activeElement.getAttribute('aria-label').startsWith('Voir Carte '+n+' ·'))
  }
  assert.equal(scrolls,2)
 }finally{s.close()}
})

test('only duplicates have a quantity badge and a single copy keeps its avatar and detail count',async()=>{
 const single={...item(),quantity:1}
 const s=page({hash:'#tcg/mon-compte/cartes',inventory:[single,item(ids.b)]})
 try{
  await until(()=>s.d.querySelectorAll('[data-profile-open]').length===2)
  const [first,second]=s.d.querySelectorAll('[data-profile-open]')
  assert.equal(first.querySelector('.portal-owned-quantity'),null)
  assert.equal(second.querySelector('.portal-owned-quantity').textContent,'×2')
  assert.equal(first.querySelector('.portal-owned-avatar img').src,rows[0].avatar_url)
  assert.match(first.getAttribute('aria-label'),/Viewers · 1 exemplaire · /)
  first.click()
  assert.match(s.d.querySelector('[data-profile-dialog]').textContent,/Exemplaires possédés\s*1\b/)
 }finally{s.close()}
})

test('gallery uses the correct portrait and count, keeps details in the dialog and flips both ways',async()=>{
 const one={...item(ids.a,{catalogue_number:50}),quantity:13}
 const two=item(ids.b)
 two.space={...two.space,avatar_url:'https://example.invalid/b.png'}
 const s=page({hash:'#tcg/mon-compte/cartes',inventory:[one,two]})
 try{
  await until(()=>s.d.querySelector('[data-profile-open]'))
  const buttons=[...s.d.querySelectorAll('[data-profile-open]')]
  for(const [index,button] of buttons.entries()){
   assert.equal(button.children.length,1)
   assert.ok(button.firstElementChild.matches('.portal-card-mini'))
   assert.equal(button.querySelector('.portal-owned-avatar img').src,[one,two][index].space.avatar_url)
   assert.equal(button.querySelector('.portal-owned-quantity').textContent,index?'×2':'×13')
   assert.doesNotMatch(button.textContent,/Carte test|N° |Normale/)
  }
  assert.match(buttons[0].getAttribute('aria-label'),/Viewers · 13 exemplaires · N° 50 · Étoile A/)
  buttons[0].click()
  const modal=s.d.querySelector('[data-profile-dialog]')
  const turn=modal.querySelector('[data-profile-flip]')
  assert.match(modal.textContent,/N° 50/)
  assert.equal(modal.querySelector('.portal-card-back img').src,rows[0].avatar_url)
  for(const back of [false,true,false]){
   assert.equal(turn.getAttribute('aria-pressed'),String(back))
   assert.equal(turn.querySelector('#profile-flip-action').textContent,back?'Voir le recto':'Voir le dos')
   assert.equal(turn.querySelector('.portal-card-front').getAttribute('aria-hidden'),String(back))
   assert.equal(turn.querySelector('.portal-card-back').getAttribute('aria-hidden'),String(!back))
   assert.equal(modal.open,true)
   turn.click()
  }
  modal.querySelector('[data-profile-close]').click()
  assert.equal(s.d.activeElement,buttons[0])
  buttons[1].click()
  assert.equal(modal.querySelector('[data-profile-flip]').getAttribute('aria-pressed'),'false')
  assert.equal(modal.querySelector('.portal-card-back img').src,two.space.avatar_url)
  buttons[1].querySelector('.portal-owned-avatar img').dispatchEvent(new s.w.Event('error'))
  assert.equal(buttons[1].querySelector('.portal-owned-avatar img'),null)
  assert.equal(buttons[1].querySelector('.portal-owned-avatar').textContent,'B')
  assert.equal(s.frames.length+s.navigations.length,0)
 }finally{s.close()}
})

test('missing portraits fall back to the streamer initial and common cards never borrow a streamer',async()=>{
 const missing=item()
 missing.space={...missing.space,avatar_url:null}
 const common={...item(),space:{common:true,display_name:'Univers commun',dcg_id:'88888888-8888-4888-8888-888888888888'}}
 const s=page({hash:'#tcg/mon-compte/cartes',inventory:[missing,common],rpc:async(n,a,normal)=>{
  const response=await normal(n,a)
  if(n==='tcg_common_catalogue')response.data[0].back_url='https://example.invalid/commun.webp'
  return response
 }})
 try{
  await until(()=>s.d.querySelector('[data-profile-open]'))
  const [first,second]=s.d.querySelectorAll('[data-profile-open]')
  assert.equal(first.querySelector('.portal-owned-avatar img'),null)
  assert.equal(first.querySelector('.portal-owned-avatar').textContent,'É')
  assert.equal(second.querySelector('.portal-owned-avatar img'),null)
  second.click()
  assert.equal(s.d.querySelector('.portal-card-back img').src,'https://example.invalid/commun.webp')
  assert.equal(s.d.querySelector('[data-profile-dialog] a').hash,'#tcg/collections-communes')
 }finally{s.close()}
})

test('transverse profile reads one authenticated server page and preserves DCG provenance',async()=>{const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item(),item(ids.b)]});try{await until(()=>s.d.querySelectorAll('[data-profile-open]').length===2);const calls=s.calls.filter(c=>c.name==='tcg_portal_inventory');assert.equal(calls.length,1);assert.deepEqual(JSON.parse(JSON.stringify(calls[0].args)),{p_search:'',p_sort:'name',p_direction:'asc',p_offset:0});assert.match(s.d.querySelector('[data-profile-open="0"]').getAttribute('aria-label'),/Étoile A/);assert.match(s.d.querySelector('[data-profile-open="1"]').getAttribute('aria-label'),/Boréal B/);assert.ok(!s.calls.some(c=>c.name==='tcg_inventory_groups'));}finally{s.close();}});
test('constellation list does not request inventory or join a game; owners get scoped management without Admin',async()=>{const s=page({hash:'#tcg/mon-compte/constellations',user:ids.ownerA});try{await until(()=>s.d.querySelector('[data-profile-list]'));assert.equal(s.d.querySelectorAll('[data-profile-list]').length,1);assert.equal(s.d.querySelector('#dcg-profile-root a[href*="streamer-creation"]').hash,'#/streamer-creation?chaine='+codes.a);assert.ok(!s.calls.some(c=>c.name==='tcg_portal_inventory'||c.args.p_action==='join'));}finally{s.close();}});
test('card dialog retains real card, collection and owned filter for the short DCG',async()=>{const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item(ids.b,{collection_id:ids.ownerB})]});try{await until(()=>s.d.querySelector('[data-profile-open]'));s.d.querySelector('[data-profile-open]').click();const link=s.d.querySelector('[data-profile-dialog] a'),params=new URLSearchParams(link.hash.split('?')[1]);assert.equal(params.get('dcg'),null);assert.equal(params.get('chaine'),codes.b);assert.equal(params.get('collection'),ids.ownerB);assert.equal(params.get('possession'),'owned');assert.ok(s.d.querySelector('[data-profile-dialog] [data-profile-close]'));assert.ok(s.d.querySelector('[data-profile-dialog] [data-profile-flip]'));assert.equal(s.d.querySelectorAll('[data-profile-dialog] tcg-card').length,1);}finally{s.close();}});
test('foreign or late private inventory never becomes a gallery',async()=>{for(const late of [false,true]){let release;const s=page({hash:'#tcg/mon-compte/cartes',rpc:(n,a,normal)=>n==='tcg_portal_inventory'?(late?new Promise(r=>release=r):{data:{actor_id:ids.onlyA,items:[item()],total:1,total_copies:2,next_offset:null},error:null}):normal(n,a)});try{if(late){await until(()=>release);await s.go('#phasmophobia');release({data:{actor_id:ids.shared,items:[item()],total:1,total_copies:2,next_offset:null},error:null});}await tick();assert.equal(s.d.querySelectorAll('[data-profile-open]').length,0);}finally{s.close();}}});
test('unsafe metadata stays escaped and cannot create an image or script',async()=>{const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item(ids.a,{name:'<img src=x onerror=alert(1)>',image_url:'javascript:alert(1)'})]});try{await until(()=>s.d.querySelector('[data-profile-open]'));assert.equal(s.d.querySelector('#dcg-profile-root img[src="x"]'),null);assert.equal(s.d.querySelector('#dcg-profile-root tcg-card').hasAttribute('image'),false);assert.match(s.d.querySelector('[data-profile-open]').getAttribute('aria-label'),/<img src=x/);}finally{s.close();}});
test('all sorts and directions request a new server page and search starts at zero',async()=>{const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item()]});try{await until(()=>s.d.querySelector('[data-profile-sort]'));for(const sort of ['name','number','rarity','collection','streamer'])for(const direction of ['asc','desc']){const select=s.d.querySelector('[data-profile-sort]');select.value=sort;select.dispatchEvent(new s.w.Event('change',{bubbles:true}));await tick();const order=s.d.querySelector('[data-profile-direction]');order.value=direction;order.dispatchEvent(new s.w.Event('change',{bubbles:true}));await tick();const last=s.calls.filter(c=>c.name==='tcg_portal_inventory').at(-1);assert.equal(last.args.p_sort,sort);assert.equal(last.args.p_direction,direction);assert.equal(last.args.p_offset,0);}const form=s.d.querySelector('[data-profile-search-form]');form.querySelector('input').value='Collection';form.dispatchEvent(new s.w.Event('submit',{bubbles:true,cancelable:true}));await tick();const last=s.calls.filter(c=>c.name==='tcg_portal_inventory').at(-1);assert.equal(last.args.p_search,'Collection');assert.equal(last.args.p_sort,'streamer');assert.equal(last.args.p_direction,'desc');}finally{s.close();}});
test('pagination reads 24 records per server page and preserves duplicate catalogue numbers',async()=>{const all=Array.from({length:30},(_,i)=>({...item(i%2?ids.a:ids.b),group_key:'g'+i,display:{...item().display,name:'Carte '+i,catalogue_number:3}}));const s=page({hash:'#tcg/mon-compte/cartes',rpc:(n,a,normal)=>n==='tcg_portal_inventory'?{data:{actor_id:ids.shared,items:all.slice(a.p_offset,a.p_offset+24),total:30,total_copies:60,next_offset:a.p_offset===0?24:null},error:null}:normal(n,a)});try{await until(()=>s.d.querySelectorAll('[data-profile-open]').length===24);s.d.querySelector('[data-profile-page="next"]').click();await until(()=>s.d.querySelectorAll('[data-profile-open]').length===6);assert.equal(s.calls.filter(c=>c.name==='tcg_portal_inventory').at(-1).args.p_offset,24);assert.match(s.d.querySelector('#dcg-profile-root').textContent,/Page 2/);}finally{s.close();}});

test('supporter appearance uses each card’s DCG and the account uses the official membership', async () => {
  const common = {...item(), space: {dcg_id: ids.admin, display_name: 'Collections communes', common: true}};
  const calls = [];
  const s = page({
    hash: '#tcg/mon-compte/cartes',
    inventory: [item(), item(ids.b), common],
    rpc(name, args, normal) {
      if (name !== 'tcg_dcg_rpc' || args.p_rpc !== 'tcg_supporter_appearance') return normal(name, args);
      calls.push(args);
      const space = rows.find(row => row.dcg_id === args.p_dcg_id);
      return {data: {actor_id: ids.shared, dcg_id: space.dcg_id, data: {
        owner_id: ids.shared, broadcaster_id: space.broadcaster_id, self_active: space.dcg_id === ids.a,
        cards: args.p_args.p_card_ids.map(model_id => ({model_id, active: space.dcg_id === ids.a}))
      }}, error: null};
    }
  });
  try {
    await until(() => s.d.querySelectorAll('#dcg-profile-root tcg-card').length === 3);
    s.w.DEADELUSTV_CONFIG = {twitchBroadcasterId: rows[0].broadcaster_id};
    s.w.eval(read('public/assets/supporter.js'));
    const cards = [...s.d.querySelectorAll('#dcg-profile-root tcg-card')];
    assert.deepEqual(cards.map(card => card.getAttribute('data-supporter-dcg')), [ids.a, ids.b, null]);
    const avatar = s.d.createElement('button');
    s.d.body.append(avatar);
    s.w.TCGSupport.watchAvatar(avatar);
    for (const card of cards) s.w.TCGSupport.registerCard(card);
    await s.w.TCGSupport.refresh();
    assert.deepEqual(calls.map(call => call.p_dcg_id), [ids.a, ids.b]);
    assert.deepEqual(cards.map(card => card.getAttribute('supporter-active')), ['true', 'false', 'false']);
    assert.equal(avatar.getAttribute('data-supporter-active'), 'true');
    assert.ok(!s.calls.some(call => call.name === 'tcg_supporter_appearance'));
    s.d.querySelector('[data-profile-open]').click();
    assert.equal(s.d.querySelector('[data-profile-dialog] tcg-card').getAttribute('data-supporter-dcg'), ids.a);
    await s.auth(null);
    assert.equal(avatar.getAttribute('data-supporter-active'), 'false');
  } finally { s.close(); }
});

test('a refused appearance lookup does not repeat on each refresh or card render', async () => {
  let refusals = 0;
  const s = page({
    hash: '#tcg/mon-compte/cartes', inventory: [item()],
    rpc(name, args, normal) {
      if (name !== 'tcg_dcg_rpc' || args.p_rpc !== 'tcg_supporter_appearance') return normal(name, args);
      refusals++;
      return {data: null, error: {code: '42501'}};
    }
  });
  try {
    await until(() => s.d.querySelector('#dcg-profile-root tcg-card'));
    const card = s.d.querySelector('#dcg-profile-root tcg-card');
    s.w.eval(read('public/assets/supporter.js'));
    s.w.TCGSupport.registerCard(card);
    await s.w.TCGSupport.refresh();
    s.w.TCGSupport.registerCard(card);
    await s.w.TCGSupport.refresh();
    await s.w.TCGSupport.refresh();
    assert.equal(refusals, 1);
    assert.equal(card.getAttribute('supporter-active'), 'false');
    assert.ok(!s.calls.some(call => call.name === 'tcg_supporter_appearance'));
  } finally { s.close(); }
});
