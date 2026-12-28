const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),html=read('public/index.html');
test('Contact is in the common footer and signed-in history and administration are in the account menu',()=>{
 const footer=html.slice(html.indexOf('<footer'),html.indexOf('</footer>'));
 const account=html.slice(html.indexOf('id="site-account-menu"'),html.indexOf('id="site-account-signin"'));
 assert.match(footer,/<a[^>]+href="#contact"[^>]+data-contact-open/);
 assert.match(account,/href="#mes-demandes"[^>]+data-contact-mine-open[^>]+hidden/);
 assert.match(account,/href="admin\/access-center\.html"[^>]+data-contact-admin-open[^>]+hidden/);
 assert.match(html,/id="site-account-news-link"/);assert.match(html,/id="site-account-journal-link"/);assert.match(html,/id="site-account-crew-link"/);
});
test('the shared contact assets exist and load after the original router with the website auth adapter',()=>{
 assert.match(html,/<link[^>]+href="assets\/contact-centre\.css\?rev=finitions-dcg-04"/);
 assert.match(html,/<script[^>]+src="assets\/contact-centre\.js\?rev=[^"\s]+"[^>]+data-contact-host="site"/);
 assert.ok(html.indexOf('assets/contact-centre.js')>html.indexOf('assets/app.js'));
 assert.doesNotThrow(()=>new vm.Script(read('public/assets/contact-centre.js')));
 assert.ok(read('public/assets/contact-centre.css').length>1000);
 const source=read('public/assets/contact-centre.js');
 assert.match(source,/name="message" aria-describedby="contact-message-help"/);
 assert.match(source,/id="contact-message-help">Tu peux inclure dans ton message des liens vers des captures d’écran ou des vidéos/);
 assert.match(source,/Le DCG → Autre/);
});
test('the contact module reuses existing auth without embedding privileged credentials or a second Supabase client',()=>{
 const source=read('public/assets/contact-centre.js');assert.doesNotMatch(source,/createClient\s*\(|sb_secret_|service_role/);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
});

const {fixture, tick, deferred} = require('./helpers/site-auth-fixture.cjs');
const signal = 'tcg_card_removal_admin_alert';
async function notifications(t, {user='viewer', staff=false, notice=false, counts={}}={}) {
 const p=fixture({contact:true,user,news:false});
 t.after(()=>p.close());
 p.handlers.site_support_access=()=>({data:{staff,...counts}});
 p.handlers[signal]=()=>({data:notice});
 await p.api.refresh();await tick();
 const root=p.$('site-notifications');
 return {...p,root,button:p.$('site-notifications-toggle'),panel:p.$('site-notifications-panel'),
  count:root.querySelector('[data-site-count]'),find:selector=>root.querySelector(selector)};
}
async function individual(t,options,rows){
 const p=await notifications(t,options);
 p.handlers.site_notifications=({args,user})=>{
  assert.equal(args.p_actor,user);
  if(args.p_action==='delete')rows=rows.filter(n=>n.key!==args.p_key);
  if(args.p_action==='read')rows.find(n=>n.key===args.p_key).unread=false;
  return {data:{actor:user,items:structuredClone(rows),unread:rows.filter(n=>n.unread).length,page:0,more:false}};
 };
 await p.w.SiteContact.refresh();await tick();p.button.click();
 return p;
}
test('read and direct delete act on a single reply, without opening a ticket or closing the bell',async t=>{
 const rows=[1,2].map(n=>({key:'mine:'+n,kind:'mine',ticket:'ticket'+n,number:String(n),unread:true}));
 const p=await individual(t,{counts:{my_unread:2}},rows);
 assert.equal(p.root.querySelectorAll('[data-notice="mine"]').length,2);
 p.find('[data-action="read"][data-key="mine:2"]').click();await tick();
 assert.equal(p.count.textContent,'1');assert.equal(p.find('[data-action="read"][data-key="mine:2"]'),null);
 p.find('[data-action="delete"][data-key="mine:1"]').click();await tick();
 assert.equal(rows[0].unread,true);assert.ok(p.count.hidden);
 assert.ok(!p.panel.hidden);assert.ok(!p.w.document.querySelector('.contact-dialog').open);
 assert.ok(!p.calls.some(c=>c.name==='site_support_my_detail'||c.name==='site_support_my_requests'));
 await p.w.SiteContact.refresh();await tick();
 assert.equal(p.find('[data-key="mine:1"]'),null);
 p.find('[data-action="delete"][data-key="mine:2"]').click();await tick();
 assert.match(p.panel.textContent,/Aucune nouvelle/);
});
test('support actions never close a ticket or turn the generic notice into a link',async t=>{
 const rows=[{kind:'signal',key:'signal:opaque',unread:true},
  {kind:'incoming',key:'incoming:2:0',ticket:'a',number:'2',unread:true},
  {kind:'updates',key:'updates:4',ticket:'b',number:'3',unread:true}];
 const p=await individual(t,{staff:true,notice:true,counts:{new_count:1,updates_count:1}},rows);
 assert.equal(p.find('.notice-required').closest('a,button,[tabindex]'),null);
 assert.equal(p.find('.notice-required').textContent,'Une intervention est requise.');
 p.find('[data-action="delete"][data-key="signal:opaque"]').click();await tick();
 assert.equal(p.find('.notice-required'),null);
 p.find('[data-action="read"][data-key="incoming:2:0"]').click();await tick();
 assert.equal(p.count.textContent,'1');
 assert.equal(p.$('site-account-menu').querySelector('[data-account-pending]').textContent,'2');
 assert.ok(!p.calls.some(c=>c.name.startsWith('site_support_admin_')));
 p.handlers.site_support_access=()=>({data:{staff:false}});
 await p.w.SiteContact.refresh();await tick();
 assert.equal(p.find('[data-action]'),null);
});
test('opening an individual site reply requests only its own conversation',async t=>{
 const p=await individual(t,{counts:{my_unread:1}},[{key:'mine:8',kind:'mine',ticket:'specific',number:'4',unread:true}]);
 p.handlers.site_support_my_detail=({args})=>({data:{id:args.p_id,number:4,area:'site',topic:'suggestion',status:'new',conversation:{items:[]}}});
 p.find('[data-notice="mine"]').click();await tick();
 assert.equal(p.calls.find(c=>c.name==='site_support_my_detail').args.p_id,'specific');
 assert.ok(p.panel.hidden&&p.w.document.querySelector('.contact-dialog').open);
});
test('a failed write keeps the alert, and a delayed write cannot follow another session',async t=>{
 const p=await individual(t,{counts:{my_unread:1}},[{key:'mine:8',kind:'mine',ticket:'specific',number:'4',unread:true}]);
 p.handlers.site_notifications=()=>({error:{message:'private'}});
 p.find('[data-action="delete"]').click();await tick();
 assert.match(p.panel.textContent,/non confirmée/);assert.doesNotMatch(p.panel.textContent,/private/);
 const wait=deferred();p.handlers.site_notifications=()=>wait.promise;
 p.find('[data-action="delete"]').click();assert.ok(p.find('[data-action="read"]').disabled);
 p.change(null);await p.advance(0);
 wait.resolve({data:{actor:'viewer',items:[],unread:0,page:0}});await tick();
 assert.ok(p.root.hidden);assert.equal(p.find('[data-action]'),null);
});
test('the site bell is hidden to guests and uses only personal replies for players',async t=>{
 const p=await notifications(t,{user:null,counts:{new_count:3,my_unread:1}});
 assert.ok(p.root.hidden);
 p.change('player');await p.advance(0);
 assert.ok(!p.root.hidden);
 assert.equal(p.count.textContent,'1');
 assert.equal(p.find('[data-notice="incoming"]'),null);
 assert.ok(!p.calls.some(c=>c.name===signal));
 let filter;
 p.client.rpc=async(name,args)=>{
  if(name==='site_support_my_requests'){filter=args.p_unread;return {data:{items:[]}};}
  return {data:{my_unread:1}};
 };
 p.button.click();p.find('[data-notice="mine"]').click();await tick();
 assert.ok(p.panel.hidden);assert.equal(filter,true);
 assert.ok(p.w.document.querySelector('.contact-dialog').open);
});
test('support counters stay separate from a single plain-text intervention notice',async t=>{
 const p=await notifications(t,{staff:true,notice:true,counts:{new_count:2,updates_count:1,my_unread:1}});
 assert.equal(p.count.textContent,'5');
 const notice=p.find('.notice-required');
 assert.equal(notice.textContent,'Une intervention est requise.');
 assert.equal(notice.childElementCount,0);
 assert.equal(notice.closest('button,a,[tabindex]'),null);
 assert.equal(p.root.querySelector('a,[href],[src],[onclick]'),null);
 assert.equal(p.find('[data-notice="updates"]').textContent,'1 réponse de joueur');
 assert.equal(p.$('site-account-menu').querySelector('[data-account-pending]').textContent,'3');
 assert.equal(p.w.document.querySelector('.contact-alert'),null);
 p.handlers[signal]=()=>({data:false});
 p.find('[data-site-refresh]').click();await tick();
 assert.equal(p.find('.notice-required'),null);
 assert.equal(p.count.textContent,'4');
 assert.ok(!p.calls.some(c=>c.name==='tcg_admin_card_deletion_requests'));
});
test('only an affirmative server response can raise an intervention, regardless of Twitch name',async t=>{
 const p=await notifications(t,{staff:true,notice:false,user:'yekelle'});
 assert.ok(p.count.hidden);assert.match(p.panel.textContent,/Aucune nouvelle/);
 for(const result of [{data:{pending:true,body:'detail'}},{data:'true'},{error:{message:'detail'}}]){
  p.handlers[signal]=()=>result;await p.w.SiteContact.refresh();await tick();
  assert.ok(p.count.hidden);assert.doesNotMatch(p.panel.textContent,/intervention|detail/i);
  assert.match(p.panel.textContent,/incomplète/);
 }
 p.handlers[signal]=()=>({data:true});await p.w.SiteContact.refresh();await tick();
 assert.equal(p.count.textContent,'1');
 p.handlers.site_support_access=()=>({data:{staff:false}});
 await p.w.SiteContact.refresh();await tick();
 assert.ok(p.count.hidden);assert.equal(p.find('.notice-required'),null);
});
test('a late response cannot follow a new session or replace a more recent refresh',async t=>{
 const p=await notifications(t,{staff:true});
 for(const change of [false,true]){
  const wait=deferred();p.handlers[signal]=()=>wait.promise;
  await p.w.SiteContact.refresh();await tick();
  p.handlers[signal]=()=>({data:false});
  if(change){p.change('other');await p.advance(0);}else await p.w.SiteContact.refresh();
  await tick();wait.resolve({data:true});await tick();
  assert.ok(p.count.hidden);assert.equal(p.find('.notice-required'),null);
 }
 p.handlers[signal]=()=>({data:true});await p.w.SiteContact.refresh();await tick();
 p.button.click();p.change(null);await p.advance(0);
 assert.ok(p.root.hidden&&p.panel.hidden);assert.equal(p.find('.notice-required'),null);
});
test('bell, account and keyboard close each other correctly',async t=>{
 const p=await notifications(t);
 p.click();p.button.click();assert.equal(p.panel.hidden,false);
 assert.equal(p.$('site-account-toggle').getAttribute('aria-expanded'),'false');
 p.w.document.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Escape'}));
 assert.ok(p.panel.hidden);assert.equal(p.w.document.activeElement,p.button);
 p.button.click();p.click();assert.ok(p.panel.hidden);
 p.button.click();p.w.document.body.click();assert.ok(p.panel.hidden);
 p.button.click();p.find('[data-site-close]').click();assert.ok(p.panel.hidden);
});
test('the bell waits 500 ms outside both surfaces, even when crossing the account avatar',async t=>{
 const p=await notifications(t);
 const mouse=(area,type)=>area.dispatchEvent(new p.w.PointerEvent(type,{pointerType:'mouse'}));
 mouse(p.button,'pointerenter');
 assert.ok(p.panel.hidden);
 p.button.click();
 for(const [from,to] of [[p.button,p.panel],[p.panel,p.button]]){
  mouse(from,'pointerleave');
  mouse(p.$('site-account'),'pointerenter');
  await p.advance(499);
  assert.equal(p.button.getAttribute('aria-expanded'),'true');
  mouse(to,'pointerenter');
  await p.advance(600);
  assert.ok(!p.panel.hidden);
 }
 mouse(p.button,'pointerleave');
 await p.advance(499);
 assert.ok(!p.panel.hidden);
 await p.advance(1);
 assert.ok(p.panel.hidden);
 assert.equal(p.button.getAttribute('aria-expanded'),'false');
});
test('the bell fades before hiding and can be reopened mid-transition',async t=>{
 const p=await notifications(t);
 let transitions=[];
 p.panel.getAnimations=()=>transitions;
 p.button.click();
 for(const reopen of [true,false]){
  const fade=deferred();
  transitions=[{finished:fade.promise}];
  p.panel.dispatchEvent(new p.w.PointerEvent('pointerleave',{pointerType:'mouse'}));
  await p.advance(500);
  assert.equal(p.button.getAttribute('aria-expanded'),'false');
  assert.ok(!p.panel.hidden&&p.panel.inert&&p.panel.classList.contains('is-closing'));
  if(reopen)p.button.click();
  transitions=[];
  if(reopen)fade.reject(new Error('Transition reversed'));
  else fade.resolve();
  await tick();
  assert.equal(p.panel.hidden,!reopen);
  assert.equal(p.panel.inert,!reopen);
  assert.equal(p.button.getAttribute('aria-expanded'),String(reopen));
 }
});
test('the bell stays open on touch and while navigating its controls with the keyboard',async t=>{
 const p=await notifications(t);
 p.button.click();
 p.button.dispatchEvent(new p.w.PointerEvent('pointerleave',{pointerType:'touch'}));
 await p.advance(600);
 assert.ok(!p.panel.hidden);
 p.panel.dispatchEvent(new p.w.PointerEvent('pointerleave',{pointerType:'mouse'}));
 p.w.document.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Tab'}));
 p.find('[data-site-refresh]').focus();
 await p.advance(600);
 assert.ok(!p.panel.hidden);
 p.$('site-account-toggle').focus();
 assert.ok(p.panel.hidden);
});
test('the signal cannot move to a silently changed user and a timeout does not block Support',async t=>{
 const p=await notifications(t,{staff:true,counts:{updates_count:1}});
 p.handlers[signal]=()=>new Promise(()=>{});
 await p.w.SiteContact.refresh();await p.advance(20001);
 assert.match(p.panel.textContent,/incomplète/);assert.equal(p.count.textContent,'1');
 const wait=deferred();p.handlers[signal]=()=>wait.promise;
 await p.w.SiteContact.refresh();p.silentChange('other');wait.resolve({data:true});await tick();
 assert.ok(p.root.hidden);assert.equal(p.find('.notice-required'),null);
});
