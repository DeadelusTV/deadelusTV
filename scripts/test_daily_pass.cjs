'use strict';
// Session réelle du module du site + contrôleur du Pass, sans réseau ni SDK externe.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const authSource=read('public/assets/site-auth.js'),passSource=read('public/assets/daily-pass.js');
const {accountElement,accountTimeout}=require('./helpers/account-dom.cjs');
const tick=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
function page({stored=false,search='',blocked=false,uid='alice',handler,getUser,serviceReady=true}={}){
 const nodes=new Map(),events=[],listeners={},timers=[],calls=[];let created=0,owner=uid,authCallback,now=Date.now(),fail=false;
 const element=id=>{if(!nodes.has(id))nodes.set(id,accountElement());return nodes.get(id);};
 const user=()=>owner?{id:owner,user_metadata:{preferred_username:owner}}:null;
 const client={auth:{onAuthStateChange(fn){authCallback=fn;},getUser:async()=>{if(fail)throw Error('private diagnostic');return getUser?getUser():{data:{user:user()}};},getSession:async()=>({data:{session:owner?{user:user(),access_token:'scoped-session'}:null}}),signOut:async()=>{owner=null;authCallback?.('SIGNED_OUT',null);return{};}},
  from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{enabled:false}})}),
  rpc:async()=>({data:{status:'disabled'}}),functions:{invoke:async(...args)=>{calls.push(args);return handler?handler(...args):{data:{status:'recorded',step:1,gains:[]}};}}};
 const context={location:{search,hash:'#accueil'},DEADELUSTV_DCG_CONFIG:{dailyPassServiceReady:serviceReady},supabase:{createClient(){created++;return client;}},
  document:{createElement:()=>accountElement(),visibilityState:'visible',getElementById:id=>id==='daily-pass-root'?null:element(id),querySelector(){return null;},addEventListener(){}},
  localStorage:{getItem(){if(blocked)throw Error('blocked');return stored?'stored-session':null;}},sessionStorage:{getItem(){return null;}},
  URL,URLSearchParams,Date:class extends Date{static now(){return now;}},Event:class{constructor(type){this.type=type;}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},
  addEventListener(type,fn){(listeners[type]??=[]).push(fn);},dispatchEvent(event){events.push(event);for(const fn of listeners[event.type]||[])fn(event);},
  setTimeout:accountTimeout,clearTimeout,setInterval(fn){timers.push(fn);return timers.length;},AbortSignal,
  fetch:async()=>({ok:true,json:async()=>({role:null})})};
 context.window=context;vm.createContext(context);vm.runInContext(authSource,context);context.DCGPortal={client:()=>context.DEADELUSTV_AUTH.getClient()};vm.runInContext(passSource,context);
 return{context,calls,events,timers,element,get created(){return created;},advance(ms){now+=ms;},failAuth(){fail=true;},
  async switchTo(id){owner=id;authCallback?.(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null);await new Promise(r=>setTimeout(r,5));await tick();}};
}
test('anonymous visits and blocked storage keep Auth lazy and make no Pass call',async()=>{
 for(const blocked of [false,true]){const p=page({blocked});await tick();assert.equal(p.created,0);assert.equal(p.calls.length,0);assert.equal(p.context.DEADELUSTV_AUTH.userId,null);}
});
test('portal and account show the same consecutive days and best streak above the ten diamonds',async()=>{
 const {JSDOM}=require('jsdom');
 const state={status:'recorded',step:1,cycle:4,streak_days:21,best_streak_days:42};
 const p=page({stored:true,handler:()=>({data:state})});await tick();
 const host=p.element('view'),reported=[];
 for(const view of ['progress','details']){
  p.context.DCGDailyPass.mount(host,{view,onStreak:(owner,streak)=>reported.push([owner,streak?.current,streak?.best])});
  assert.deepEqual(reported.at(-1),['alice',21,42]);
  const fragment=JSDOM.fragment(host.innerHTML);
  const stats=fragment.querySelector('.pass-streaks');
  assert.ok(stats.nextElementSibling.matches('.daily-pass-scroll'));
  assert.deepEqual([...stats.querySelectorAll('dt')].map(e=>e.textContent),['Série en cours','Record personnel']);
  assert.deepEqual([...stats.querySelectorAll('dd')].map(e=>e.textContent),['21 jours','42 jours']);
  assert.equal(fragment.querySelectorAll('[data-day]').length,10);
 }
 assert.equal(p.calls.length,1);
 await p.switchTo(null);
 assert.deepEqual(reported.at(-1),[null,undefined,undefined]);
 assert.doesNotMatch(host.innerHTML,/pass-streaks|21 jours|42 jours/);
});
test('the streak starts at one and is hidden when server counters are missing or inconsistent',async()=>{
 const data={status:'recorded',step:1,streak_days:1,best_streak_days:1};
 const p=page({stored:true,handler:()=>({data:{...data}})});await tick();
 const host=p.element('view');p.context.DCGDailyPass.mount(host);
 assert.equal(host.innerHTML.match(/<strong>1<\/strong> jour<\/dd>/g)?.length,2);
 for(const pair of [[undefined,undefined],[3,2],[-1,0],['1',2],[1,1.5]]){
  [data.streak_days,data.best_streak_days]=pair;
  await p.context.DCGDailyPass.refresh();
  assert.doesNotMatch(host.innerHTML,/pass-streaks/);
  assert.match(host.innerHTML,/Jour 1 sur 10/);
 }
});
test('the standard Pass shows one and two five-card boosters after the eight Alkahest days',async()=>{
 const p=page();await tick();
 const host=p.element('view');
 for(const view of ['progress','details']){
  p.context.DCGDailyPass.mount(host,{view});
  const days=[...host.innerHTML.matchAll(/data-day="\d+"[^>]*aria-label="Jour \d+ : ([^"]+?) —/g)].map(match=>match[1]);
  assert.deepEqual(days,[...Array.from({length:8},(_,i)=>'+'+(i+1)*5+' Alkahests'),'1 booster de 5 cartes','2 boosters de 5 cartes']);
 }
});
test('the Pass preserves old three-card visits alongside new doubled five-card rewards',async()=>{
 const legacy={kind:'booster',booster_count:1,card_count:3};
 const state={status:'recorded',step:10,cycle:2,claim_mode:'per_visit',
  rewards:[...Array.from({length:8},(_,i)=>({kind:'dust',amount:(i+1)*10})),
   {kind:'booster',booster_count:2,card_count:5},{kind:'booster',booster_count:4,card_count:5}],
  history:[{id:'old',step:9,claimed:true,reward:legacy}],
  pending_rewards:[{id:'previous',cycle:1,step:10,claimable:true,reward:{...legacy,booster_count:2}}]};
 const p=page({stored:true,handler:()=>({data:state})});await tick();
 const host=p.element('view');p.context.DCGDailyPass.mount(host);
 assert.match(host.innerHTML,/Jour 9 : 1 booster de 3 cartes — récompense reçue/);
 assert.match(host.innerHTML,/Jour 10 : 4 boosters de 5 cartes/);
 assert.match(host.innerHTML,/data-pass-visit="previous".*?<strong>2 boosters de 3 cartes<\/strong>/);
});
test('automatic credits group old and new boosters separately for the same DCG',async()=>{
 const item={kind:'booster',login:'Alice',booster_count:1};
 const notices=[{...item,id:1,card_count:3},{...item,id:2,card_count:5},{...item,id:3}];
 const p=page({stored:true,handler:()=>({data:{status:'recorded',auto_notices:notices}})});
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM();
 try{
  const doc=dom.window.document;
  p.context.document.body=doc.body;
  p.context.document.createElement=tag=>doc.createElement(tag);
  await tick();
  assert.deepEqual([...doc.querySelectorAll('.daily-pass-auto-dialog li')].map(li=>li.textContent),
   ['Alice : 1 booster de 3 cartes','Alice : 2 boosters de 5 cartes']);
 }finally{dom.window.close();}
});
test('stored session on the site home is validated and records presence without any Pass markup',async()=>{
 const p=page({stored:true});await tick();assert.equal(p.created,1);assert.equal(p.context.DEADELUSTV_AUTH.userId,'alice');assert.deepEqual(JSON.parse(JSON.stringify(p.calls)),[['tcg-daily-pass',{body:{}}]]);
 const view=p.element('view');p.context.DCGDailyPass.mount(view);assert.match(view.innerHTML,/Jour 1/);assert.equal(p.calls.length,1);
 p.context.DCGDailyPass.unmount();p.advance(61000);p.timers[0]();await tick();assert.equal(p.calls.length,2);
});
test('Crew OAuth callback does not consume its code or restore the other Auth project',async()=>{
 const p=page({stored:true,search:'?crew_auth=1&code=crew-code'});await tick();assert.equal(p.created,0);assert.equal(p.calls.length,0);
});

test('the test site stays in preparation while its presence service is not deployed',async()=>{
 const p=page({stored:true,serviceReady:false});await tick();assert.equal(p.context.DEADELUSTV_AUTH.userId,'alice');assert.equal(p.calls.length,0);
 const view=p.element('view');p.context.DCGDailyPass.mount(view);assert.match(view.innerHTML,/Bientôt disponible/);assert.doesNotMatch(view.innerHTML,/Actualiser|Impossible de vérifier|Vérification de ta progression/);
 p.advance(360000);p.timers[0]();await tick();assert.equal(p.calls.length,0);

});
test('invalid stored session is verified by Auth and never requests rewards',async()=>{
 const p=page({stored:true,getUser:async()=>({error:{message:'expired'}})});await tick();assert.equal(p.created,1);assert.equal(p.context.DEADELUSTV_AUTH.userId,null);assert.equal(p.calls.length,0);
});
test('late reward response after sign-out is discarded, including on a later route mount',async()=>{
 let release;const p=page({stored:true,handler:()=>new Promise(r=>release=r)});await tick();assert.equal(p.calls.length,1);
 await p.context.DEADELUSTV_AUTH.signOut();release({data:{status:'recorded',gains:[{kind:'dust',amount:5,login:'OLD_ACCOUNT'}]}});await tick();
 const view=p.element('view');p.context.DCGDailyPass.mount(view);assert.doesNotMatch(view.innerHTML,/OLD_ACCOUNT/);assert.doesNotMatch(view.innerHTML,/OLD_ACCOUNT/);assert.equal(p.events.some(e=>e.type==='tcg:daily-pass-change'),false);
});
test('account switch invalidates the old pending request and records the newly verified identity',async()=>{
 const releases=[];const p=page({stored:true,handler:()=>new Promise(r=>releases.push(r))});await tick();await p.switchTo('bob');assert.equal(p.context.DEADELUSTV_AUTH.userId,'bob');assert.equal(p.calls.length,2);
 releases[0]({data:{status:'recorded',gains:[{kind:'dust',amount:5,login:'OLD_ACCOUNT'}]}});releases[1]({data:{status:'recorded',step:2,gains:[]}});await tick();
 const view=p.element('view');p.context.DCGDailyPass.mount(view);assert.match(view.innerHTML,/Jour 2/);assert.doesNotMatch(view.innerHTML,/OLD_ACCOUNT/);
});
test('failed session revalidation clears identity and suspends further Pass requests',async()=>{
 const p=page({stored:true});await tick();p.failAuth();await p.context.DEADELUSTV_AUTH.refresh();assert.equal(p.context.DEADELUSTV_AUTH.userId,null);
 p.advance(61000);p.timers[0]();await tick();assert.equal(p.calls.length,1);
});
test('the common controller is loaded once before portal routes on every site page',()=>{
 const html=read('public/index.html');assert.equal((html.match(/src="assets\/daily-pass.js\?/g)||[]).length,1);
 assert.ok(html.indexOf('assets/site-auth.js')<html.indexOf('assets/daily-pass.js'));
 assert.ok(html.indexOf('assets/daily-pass.js')<html.indexOf('modules/dcg/portal.js'));
 assert.match(html,/<script src="assets\/daily-pass.js[^>]* defer>/);assert.match(html,/href="assets\/daily-pass.css/);
});
test('day labels and decorative halos let the claim button receive pointer input',()=>{
 const css=read('public/assets/daily-pass.css');
 const label=css.match(/\.daily-pass--visual \.day\.is-ready \.day-number\s*\{([^}]+)\}/)[1];
 assert.match(label,/pointer-events:\s*none\b/);
 assert.match(label,/\buser-select:\s*none\b/);
 assert.match(css,/\.daily-pass--visual \.day::before\s*\{[^}]*pointer-events:\s*none\b/);
});
test('claimable day labels belong to the claim buttons on both the portal and profile',async()=>{
 const visit='00000000-0000-4000-8000-000000000003';
 for(const view of ['progress','details']){
  const state={status:'recorded',step:3,cycle:1,claim_mode:'per_visit',history:[{id:visit,step:3,claimable:true}]};
  const p=page({stored:true,handler:async()=>({data:state})});
  await tick();
  const host=p.element('view');
  p.context.DCGDailyPass.mount(host,{view});
  const days=[...host.innerHTML.matchAll(/<li class="day daily-pass-day[^"]*" data-day="(\d+)"[^>]*>([\s\S]*?)<\/li>/g)];
  assert.equal(days.length,10);
  for(const [,day,body] of days){
   if(day==='3'){
    const hit=body.match(/<button class="claim-hit"([^>]*)>\s*<span class="day-number"[^>]*>J3<\/span>\s*<\/button>/);
    assert.ok(hit);
    assert.ok(hit[1].includes('data-visit-id="'+visit+'"'));
   }else assert.doesNotMatch(body,/data-daily-pass-claim/);
  }
  const button={dataset:{visitId:visit}};
  host.dispatchEvent({type:'click',target:{closest:selector=>selector==='[data-daily-pass-claim]'?button:null}});
  await tick();
  assert.ok(p.calls.some(([,args])=>args.body.action==='claim'&&args.body.visit_id===visit));
 }
});
test('profile Pass keeps outstanding claims and the supporter bonus after the history is removed',async()=>{
 const state={status:'recorded',cycle:2,step:1,claim_mode:'per_visit',
  channels:[{login:'DeadelusTV',status:'claimed',balance_after:5152}],supporter_bonus:{enabled:true,active:true},
  recent_credits:[{kind:'dust',amount:5,login:'DeadelusTV'}],
  pending_rewards:[{id:'previous',cycle:1,step:2,claimable:true,reward:{kind:'dust',amount:10}}]};
 const p=page({stored:true,handler:async()=>({data:state})});
 await tick();
 const host=p.element('view');
 p.context.DCGDailyPass.mount(host,{view:'details'});
 assert.match(host.innerHTML,/Toutes les récompenses quotidiennes du Connexion Pass sont doublées du jour 1 au jour 10\./);
 assert.match(host.innerHTML,/data-daily-pass-claim-all/);
 assert.match(host.innerHTML,/data-visit-id="previous"/);
 assert.doesNotMatch(host.innerHTML,/Une visite connectée valide ton jour|Cliquer pour récupérer|Historique des gains|Solde :|FAQ du Pass/);
});
test('site follow renewal stays on the dedicated Pass gateway and preserves confirmed gains',async()=>{
 let reads=0;const p=page({stored:true,handler:async(name,options)=>{
  assert.equal(name,'tcg-daily-pass');
  if(options.body.action==='verify_follow')return{data:{ok:true,failed_count:0}};
  const first=++reads===1;return{data:{status:'recorded',step:1,channels:[{login:'second',status:first?'verification_required':'claimed'}],gains:[{kind:'dust',amount:5,login:first?'first':'second'}]}};
 }});await tick();
 assert.deepEqual(JSON.parse(JSON.stringify(p.calls)),[['tcg-daily-pass',{body:{}}],['tcg-daily-pass',{body:{action:'verify_follow'}}],['tcg-daily-pass',{body:{}}]]);
 const view=p.element('view');p.context.DCGDailyPass.mount(view);assert.match(view.innerHTML,/\+5 Alkahests chez first/);assert.match(view.innerHTML,/\+5 Alkahests chez second/);
});
