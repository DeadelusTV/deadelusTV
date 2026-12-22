'use strict';const test=require('node:test'),assert=require('node:assert/strict');const{page,read,ids,codes,rows,tick,until}=require('./helpers/portal-dcg-dom.cjs');
const item=(dcg=ids.a,extra={})=>({group_key:dcg+':one',quantity:2,display:{model_id:ids.onlyA,name:'Carte test',collection:'Viewers',rarity_level:3,finish:'normal',star_count:3,is_first:false,catalogue_number:3,...extra},space:rows.find(s=>s.dcg_id===dcg)});
test('transverse profile reads one authenticated server page and preserves DCG provenance',async()=>{const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item(),item(ids.b)]});try{await until(()=>s.d.querySelectorAll('[data-profile-open]').length===2);const calls=s.calls.filter(c=>c.name==='tcg_portal_inventory');assert.equal(calls.length,1);assert.deepEqual(JSON.parse(JSON.stringify(calls[0].args)),{p_search:'',p_sort:'name',p_direction:'asc',p_offset:0});assert.match(s.d.querySelector('#dcg-profile-root').textContent,/Étoile A/);assert.match(s.d.querySelector('#dcg-profile-root').textContent,/Boréal B/);assert.ok(!s.calls.some(c=>c.name==='tcg_inventory_groups'));}finally{s.close();}});
test('constellation list does not request inventory or join a game; owners get scoped management without Admin',async()=>{const s=page({hash:'#tcg/mon-compte/constellations',user:ids.ownerA});try{await until(()=>s.d.querySelector('[data-profile-list]'));assert.equal(s.d.querySelectorAll('[data-profile-list]').length,1);assert.equal(s.d.querySelector('#dcg-profile-root a[href*="streamer-creation"]').hash,'#/streamer-creation?chaine='+codes.a);assert.ok(!s.calls.some(c=>c.name==='tcg_portal_inventory'||c.args.p_action==='join'));}finally{s.close();}});
test('card dialog retains real card, collection and owned filter for the short DCG',async()=>{const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item(ids.b,{collection_id:ids.ownerB})]});try{await until(()=>s.d.querySelector('[data-profile-open]'));s.d.querySelector('[data-profile-open]').click();const link=s.d.querySelector('[data-profile-dialog] a'),params=new URLSearchParams(link.hash.split('?')[1]);assert.equal(params.get('dcg'),null);assert.equal(params.get('chaine'),codes.b);assert.equal(params.get('collection'),ids.ownerB);assert.equal(params.get('possession'),'owned');assert.equal(s.d.querySelectorAll('[data-profile-dialog] button').length,1);assert.equal(s.d.querySelectorAll('[data-profile-dialog] tcg-card').length,1);}finally{s.close();}});
test('foreign or late private inventory never becomes a gallery',async()=>{for(const late of [false,true]){let release;const s=page({hash:'#tcg/mon-compte/cartes',rpc:(n,a,normal)=>n==='tcg_portal_inventory'?(late?new Promise(r=>release=r):{data:{actor_id:ids.onlyA,items:[item()],total:1,total_copies:2,next_offset:null},error:null}):normal(n,a)});try{if(late){await until(()=>release);await s.go('#phasmophobia');release({data:{actor_id:ids.shared,items:[item()],total:1,total_copies:2,next_offset:null},error:null});}await tick();assert.equal(s.d.querySelectorAll('[data-profile-open]').length,0);}finally{s.close();}}});
test('unsafe metadata stays escaped and cannot create an image or script',async()=>{const s=page({hash:'#tcg/mon-compte/cartes',inventory:[item(ids.a,{name:'<img src=x onerror=alert(1)>',image_url:'javascript:alert(1)'})]});try{await until(()=>s.d.querySelector('[data-profile-open]'));assert.equal(s.d.querySelector('#dcg-profile-root img[src="x"]'),null);assert.equal(s.d.querySelector('#dcg-profile-root tcg-card').hasAttribute('image'),false);assert.match(s.d.querySelector('#dcg-profile-root').textContent,/<img src=x/);}finally{s.close();}});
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
