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
 assert.match(html,/<link[^>]+href="assets\/contact-centre\.css\?rev=liens-07-4"/);
 assert.match(html,/<script[^>]+src="assets\/contact-centre\.js\?rev=liens-07-4"[^>]+data-contact-host="site"/);
 assert.ok(html.includes('assets/app.js?rev=portail-07-1-navigation"'));
 const support=read('public/admin/access-center.html');
 assert.ok(support.includes('../assets/contact-centre.css?rev=liens-07-4"'));
 assert.ok(support.includes('../assets/contact-centre.js?rev=liens-07-4"'));
 assert.ok(support.includes('access-center-layout.css?v=2"'));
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
async function navigation(t){
 const p=await notifications(t),{w}=p,find=q=>w.document.querySelector(q);
 const dialog=find('dialog.contact-dialog');
 dialog.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 p.handlers.site_support_my_requests=()=>({data:{items:[]}});
 const go=async hash=>{
  const oldURL=w.location.href;
  w.history.pushState(null,'',hash);
  w.dispatchEvent(new w.HashChangeEvent('hashchange',{oldURL,newURL:w.location.href}));
  await tick();
 };
 return {...p,dialog,find,go};
}
async function linkConversation(t,items){
 const p=await navigation(t);
 const ticket={id:'fiche',number:7,status:'new',area:'tcg',topic:'bug',conversation:{items}};
 p.handlers.site_support_my_requests=()=>({data:{items:[ticket]}});
 p.handlers.site_support_my_detail=()=>({data:ticket});
 await p.go('#mes-demandes');p.find('[data-contact-ticket]').click();await tick();
 return {...p,buttons:[...p.dialog.querySelectorAll('[data-contact-copy]')]};
}

test('Mes demandes · copier uniquement le lien choisi, en conservant le message et le brouillon',async t=>{
 const urls=['https://images.example.org/été.png?z=2&k=a%2Bb#vue','http://site.example.org/Guide_(carte)','https://example.org/'+('a'.repeat(240))];
 const first='Voir « '+urls[0]+' » puis ('+urls[1]+').';
 const {buttons,find,w,calls,advance}=await linkConversation(t,[{kind:'requester',body:first},{kind:'staff',body:urls[2]+' !'}]);
 const copied=[];
 Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>copied.push(text)}});
 assert.equal(find('.contact-message p').textContent,first);
 assert.equal(find('.contact-conversation :is(a,img,iframe,video)'),null);
 assert.deepEqual(buttons.map(b=>b.textContent),['Copier le lien 1','Copier le lien 2','Copier le lien']);
 const field=find('[name=reply]');field.value='Mon brouillon';field.dispatchEvent(new w.Event('input',{bubbles:true}));
 const count=calls.length;
 for(const i of [1,0,2]){
  assert.equal(buttons[i].type,'button');buttons[i].click();await tick();
  assert.equal(buttons[i].parentElement.querySelector('[role=status]').textContent,['Lien 1 copié','Lien 2 copié','Lien copié'][i]);
 }
 assert.deepEqual(copied,[urls[1],urls[0],urls[2]]);
 assert.equal(find('.contact-message-requester [role=status]').textContent,'');
 assert.equal(calls.length,count);assert.equal(find('[name=reply]'),field);assert.equal(field.value,'Mon brouillon');
 await advance(3000);assert.equal(find('.contact-message-staff [role=status]').textContent,'');
});

test('Mes demandes · les messages sans adresse web valide restent du texte brut',async t=>{
 const body='Exemple <img src=x> javascript:alert(1) ftp://site.example.org test@@.fr https:// https:///fichier https://.. https://exemple.org:invalide https://user:pass@example.org';
 const {find,buttons}=await linkConversation(t,[{kind:'staff',body}]);
 assert.equal(buttons.length,0);assert.equal(find('.contact-message p').textContent,body);
 assert.equal(find('.contact-message :is(img,a,iframe,script)'),null);
});

test('Mes demandes · sans permission, garder l’adresse sélectionnable et permettre un nouvel essai',async t=>{
 const link='https://aide.example.org/guide?i=42&v=1';
 const {buttons:[b],w,find}=await linkConversation(t,[{kind:'staff',body:'Voir '+link+'.'}]);
 const feedback=find('.contact-copy [role=status]');
 b.focus();b.click();await tick();
 assert.match(feedback.textContent,/manuellement/);assert.equal(w.getSelection().toString(),link);
 const clipboard={writeText:async()=>{throw Error('refus');}};
 Object.defineProperty(w.navigator,'clipboard',{value:clipboard});
 b.click();await tick();assert.match(feedback.textContent,/manuellement/);
 clipboard.writeText=async()=>{};b.click();await tick();
 assert.equal(feedback.textContent,'Lien copié');assert.equal(w.document.activeElement,b);
});

test('Mes demandes · un retour tardif du presse-papiers ne modifie pas une autre conversation',async t=>{
 const {buttons:[b],w,find}=await linkConversation(t,[{kind:'requester',body:'https://images.example.org/test.png'}]);
 const pending=deferred();let count=0;
 Object.defineProperty(w.navigator,'clipboard',{value:{writeText:()=>{count++;return pending.promise;}}});
 b.focus();b.click();b.click();assert.equal(count,1);
 find('[data-contact-back]').click();assert.ok(!b.isConnected);
 pending.reject(Error('refus'));await tick();
 assert.equal(find('.contact-copy'),null);assert.equal(w.getSelection().toString(),'');
});

test('Contact · quitter une adresse directe ferme la fenêtre sans renvoyer en arrière',async t=>{
 const {go,dialog,w,find}=await navigation(t);
 for(const hash of ['#contact','#mes-demandes','#/contact','#/mes-demandes']){
  await go(hash);assert.ok(dialog.open);
  assert.equal(find('[data-contact-mode][aria-current]').dataset.contactMode,hash.endsWith('contact')?'new':'mine');
  await go('#tcg/regles');assert.ok(!dialog.open);
  assert.equal(w.location.hash,'#tcg/regles');
 }
});
test('Contact · fermer deux liens successifs retrouve la rubrique sans traverser un autre document',async t=>{
 const {go,dialog,w}=await navigation(t),steps=[];
 const entries=['#tcg/regles','#contact','#mes-demandes'].map(hash=>({sameDocument:true,url:new w.URL(hash,w.location.href).href}));
 w.navigation={currentEntry:{index:2},entries:()=>entries};
 w.history.go=n=>steps.push(n);
 await go('#tcg/regles');await go('#contact');await go('#mes-demandes');dialog.close();
 assert.deepEqual(steps,[-2]);
 entries[0].sameDocument=false;
 await go('#contact');dialog.close();
 assert.deepEqual(steps,[-2]);
 assert.equal(w.location.hash,'#tcg/regles');
});
test('Contact · fermeture explicite, onglets et brouillon de la même session',async t=>{
 const {go,w,find,dialog}=await navigation(t);
 await go('?source=local#tcg/regles');await go('#contact');
 const input=find('[name=message]');
 input.value='Brouillon privé';input.dispatchEvent(new w.Event('input',{bubbles:true}));
 find('[data-contact-mode=mine]').click();await tick();
 assert.equal(w.location.hash,'#mes-demandes');
 find('[data-contact-close]').click();await tick();
 assert.equal(w.location.hash,'#tcg/regles');assert.equal(w.location.search,'?source=local');
 find('[data-contact-open]').click();await tick();
 assert.equal(find('[name=message]').value,'Brouillon privé');
 find('[data-contact-mode=mine]').click();await tick();dialog.close();
 assert.equal(w.location.hash,'#tcg/regles');
});
test('Mes demandes · après la reconnaissance du compte, seul l’onglet demandé est conservé',async t=>{
 const {go,find,w,change,advance,calls}=await navigation(t);
 await go('#contact');
 const input=find('[name=message]');
 input.value='Brouillon privé';input.dispatchEvent(new w.Event('input',{bubbles:true}));
 await go('#mes-demandes');
 w.dispatchEvent(new w.Event('deadelustv:verification-pending'));
 assert.equal(find('#contact-title').textContent,'Mes demandes');
 assert.equal(find('[data-contact-form]'),null);
 change('autre');await advance(0);await tick();
 assert.equal(find('#contact-title').textContent,'Mes demandes');
 assert.ok(calls.some(c=>c.name==='site_support_my_requests'&&c.user==='autre'));
 find('[data-contact-mode=new]').click();await tick();
 assert.equal(find('[name=message]').value,'');
});
test('Contact · Précédent pendant un envoi laisse finir la demande une seule fois',async t=>{
 const {go,dialog,w,find,handlers,calls}=await navigation(t),sent=deferred();
 handlers.site_support_submit=()=>sent.promise;
 handlers.site_support_my_detail=()=>({data:{id:'ticket',number:25,area:'site',status:'new',topic:'suggestion',conversation:{items:[]}}});
 await go('#contact');
 for(const [name,value,type] of [['topic','suggestion','change'],['message','Proposition pour le site','input']]){
  const input=find('[name='+name+']');input.value=value;input.dispatchEvent(new w.Event(type,{bubbles:true}));
 }
 find('[data-contact-form]').requestSubmit();await tick();
 assert.equal(w.SiteContact.busy,true);await go('#tcg/regles');assert.ok(dialog.open);
 sent.resolve({data:{id:'ticket',number:25}});await tick();
 assert.equal(w.SiteContact.busy,false);assert.ok(!dialog.open);assert.equal(w.location.hash,'#tcg/regles');
 assert.equal(calls.filter(c=>c.name==='site_support_submit').length,1);
});
test('Contact · une session absente ou expirée propose uniquement la connexion Twitch',async t=>{
 const {go,find,handlers,dialog}=await navigation(t);
 const missing=Object.assign(new Error('session absente'),{name:'AuthSessionMissingError'});
 for(const error of [null,{name:'AuthSessionMissingError'},missing,{code:'session_not_found'},{code:'refresh_token_not_found'},{status:401}]){
  handlers.user=()=>{if(error===missing)throw error;return {data:{user:null},error};};
  await go('#contact');
  assert.ok(find('[data-contact-signin]'));
  assert.equal(find('[data-contact-retry]'),null);
  assert.equal(dialog.querySelector('[role=alert]'),null);
  dialog.close();
 }
});
test('Contact · erreur temporaire, vérification en cours et reprise sans erreur résiduelle',async t=>{
 const {go,find,handlers,dialog}=await navigation(t);
 for(const error of [{status:503},{status:408},{status:429},new Error('offline')]){
  handlers.user=()=>{if(error instanceof Error)throw error;return {data:{user:null},error};};
  await go('#contact');
  assert.match(dialog.querySelector('[role=alert]').textContent,/vérifier ta connexion/);
  assert.equal(find('[data-contact-signin]'),null);
  const check=deferred();
  handlers.user=()=>check.promise;
  find('[data-contact-retry]').click();await tick();
  assert.ok(dialog.querySelector('[role=status]'));
  assert.equal(find('[data-contact-retry]'),null);
  check.resolve({data:{user:null},error:null});await tick();
  assert.ok(find('[data-contact-signin]'));
  assert.equal(dialog.querySelector('[role=alert]'),null);
  assert.equal(find('[data-contact-retry]'),null);
  dialog.close();
 }
});
test('Mes demandes · Réessayer reprend la vérification du site et retrouve la liste',async t=>{
 const {go,find,handlers,api,dialog,calls}=await navigation(t);
 handlers.user=()=>({error:{status:503},data:{user:null}});
 await api.refresh();await tick();
 assert.ok(api.verificationPending);
 await go('#mes-demandes');
 assert.equal(find('[data-contact-signin]'),null);
 assert.ok(dialog.querySelector('[role=alert]'));
 delete handlers.user;
 find('[data-contact-retry]').click();await tick();
 assert.equal(api.verificationPending,false);
 assert.equal(find('#contact-title').textContent,'Mes demandes');
 assert.equal(find('[data-contact-retry]'),null);
 assert.equal(dialog.querySelector('[role=alert]'),null);
 assert.equal(calls.filter(c=>c.name==='site_support_my_requests').length,1);
 assert.ok(!calls.some(c=>c.name==='oauth'));
});
async function contactDCG(t){
 const p=await notifications(t),w=p.w,find=q=>w.document.querySelector(q);
 const community={login:'orion',display_name:'Aurore',dcg_id:'31000000-0000-4000-8000-000000000001'};
 p.handlers.site_support_communities=({user})=>({data:{actor_id:user,items:[community]}});
 p.handlers.site_support_submit_community=()=>({data:{id:'ticket',number:25}});
 p.handlers.site_support_submit=()=>({data:{id:'ticket',number:25}});
 p.handlers.site_support_my_detail=()=>({data:{id:'ticket',number:25,area:'tcg',status:'new',topic:'other',conversation:{items:[],community}}});
 find('[data-contact-open]').click();await tick();
 const change=(name,value,event='change')=>{
  const field=find('[data-contact-form] [name='+name+']');field.value=value;
  field.dispatchEvent(new w.Event(event,{bubbles:true}));
 };
 assert.equal(find('[name=community]'),null);
 change('area','tcg');change('topic','other');change('message','Question sur le jeu','input');
 const field=()=>find('[name=community]');
 const search=async term=>{change('community',term,'input');await p.advance(240);};
 const press=(key,options={})=>field().dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options}));
 const submit=async()=>{find('[data-contact-form]').requestSubmit();await tick();};
 const sends=()=>p.calls.filter(c=>c.name.startsWith('site_support_submit'));
 return {...p,community,find,changeField:change,field,search,press,submit,sends};
}
test('Contact du portail · une communauté sélectionnée ne concerne que les demandes DCG',async t=>{
 const p=await contactDCG(t);
 await p.search('@or');
 assert.equal(p.calls.find(c=>c.name==='site_support_communities').args.p_query,'or');
 p.find('#contact-communities button').click();
 assert.equal(p.field().value,'@orion');
 await p.submit();
 const req=p.sends()[0].args;
 assert.equal(req.p_origin,'site');assert.equal(req.p_dcg_id,p.community.dcg_id);assert.equal(req.p_login,'orion');
 assert.equal(req.p_expected_actor,'viewer');
 assert.match(p.find('dialog[open]').textContent,/@orion · Aurore/);
});
test('Contact · une saisie libre reste invalide et son effacement autorise la demande générale',async t=>{
 const p=await contactDCG(t);
 await p.search('@o');
 assert.ok(!p.calls.some(c=>c.name==='site_support_communities'));
 await p.search('or');p.find('[role=option]').click();
 await p.search('ori');await p.submit();
 assert.equal(p.sends().length,0);assert.equal(p.field().validity.valid,false);
 await p.search('');await p.submit();
 assert.equal(p.sends().length,1);assert.equal(p.sends()[0].name,'site_support_submit');
 assert.equal(p.sends()[0].args.p_area,'tcg');assert.ok(!('p_dcg_id' in p.sends()[0].args));
});
test('Contact · le passage vers Le site retire la communauté et ne perd pas le message',async t=>{
 const p=await contactDCG(t);
 await p.search('au');p.find('[role=option]').click();
 p.changeField('area','site');assert.equal(p.field(),null);
 p.changeField('area','tcg');assert.equal(p.field().value,'');
 p.changeField('area','site');p.changeField('topic','suggestion');await p.submit();
 assert.equal(p.sends()[0].name,'site_support_submit');
 assert.equal(p.sends()[0].args.p_area,'site');assert.equal(p.sends()[0].args.p_message,'Question sur le jeu');
 assert.ok(!('p_dcg_id' in p.sends()[0].args));
});
test('Contact · réponse tardive ignorée après une nouvelle recherche puis un changement de compte',async t=>{
 const p=await contactDCG(t),first=deferred(),last=deferred();
 p.handlers.site_support_communities=({args,user})=>args.p_query==='au'?first.promise:
  args.p_query==='or'?{data:{actor_id:user,items:[p.community]}}:last.promise;
 await p.search('au');await p.search('or');
 first.resolve({data:{actor_id:'viewer',items:[]}});await tick();
 assert.match(p.find('[role=option]').textContent,/@orion/);
 await p.search('ori');p.change('nouveau');await p.advance(0);
 last.resolve({data:{actor_id:'viewer',items:[p.community]}});await tick();
 assert.equal(p.find('[name=area]').value,'site');assert.equal(p.field(),null);
 assert.doesNotMatch(p.find('dialog.contact-dialog[open]').textContent,/@orion|Aurore/);
 assert.equal(p.find('[name=message]').value,'');assert.equal(p.sends().length,0);
});
test('Contact · une réponse attribuée à un autre compte ne révèle aucune suggestion',async t=>{
 const p=await contactDCG(t);
 p.handlers.site_support_communities=()=>({data:{actor_id:'autre',items:[p.community]}});
 await p.search('au');
 assert.equal(p.find('[role=option]'),null);
 assert.match(p.find('#community-feedback').textContent,/indisponible/);
 assert.doesNotMatch(p.find('dialog.contact-dialog[open]').textContent,/@orion|Aurore/);
 await p.search('');await p.submit();assert.equal(p.sends()[0].name,'site_support_submit');
});
test('Contact · Échap annule aussi une recherche en cours sans fermer la demande',async t=>{
 const p=await contactDCG(t),wait=deferred();
 p.handlers.site_support_communities=()=>wait.promise;
 await p.search('au');assert.equal(p.press('Escape'),false);
 wait.resolve({data:{actor_id:'viewer',items:[p.community]}});await tick();
 assert.equal(p.find('[role=option]'),null);assert.ok(p.find('dialog.contact-dialog[open]'));
 assert.doesNotMatch(p.find('#community-feedback').textContent,/Recherche…/);
 assert.equal(p.field().value,'au');assert.equal(p.field().validity.valid,false);
});
test('Contact · clavier, reprise du même envoi et conservation du DCG en lisant les messages précédents',async t=>{
 const p=await contactDCG(t);
 p.handlers.site_support_submit_community=()=>p.sends().length===1?{error:{message:'Réponse perdue'}}:{data:{id:'ticket',number:25}};
 p.handlers.site_support_my_detail=({args})=>({data:{id:'ticket',number:25,area:'tcg',topic:'other',status:'new',
  conversation:args.p_before?{items:[]}:{items:[],community:p.community,next_before:8}}});
 await p.search('or');p.press('ArrowDown');
 assert.equal(p.field().getAttribute('aria-activedescendant'),p.find('[role=option]').id);
 p.press('Enter',{isComposing:true});assert.equal(p.field().value,'or');
 p.press('Enter');assert.equal(p.field().value,'@orion');assert.equal(p.sends().length,0);
 await p.submit();assert.equal(p.field().value,'@orion');
 await p.submit();assert.equal(p.sends().length,2);
 assert.ok(p.sends()[0].args.p_request);assert.deepEqual(p.sends()[0].args,p.sends()[1].args);
 p.find('[data-contact-older]').click();await tick();
 assert.match(p.find('dialog.contact-dialog[open]').textContent,/@orion · Aurore/);
});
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

test('E5 • retrait de Mes demandes, annulation et retour à la liste actualisée sans quitter le portail',async t=>{
 const {go,find,handlers,calls,w}=await navigation(t);
 const ticket={id:'fiche',number:7,status:'resolved',area:'tcg',topic:'bug',removal_version:'v7',conversation:{items:[]}};
 let removed=false;
 handlers.site_support_my_requests=()=>({data:{items:removed?[]:[ticket]}});
 handlers.site_support_my_detail=()=>({data:ticket});
 handlers.site_support_my_remove=()=>{removed=true;return {data:{action:'remove',id:'fiche'}};};
 await go('#mes-demandes');find('[data-contact-ticket]').click();await tick();
 find('[data-remove-ask]').click();assert.equal(find('[data-remove-confirm]').hidden,false);
 find('[data-remove-cancel]').click();assert.equal(removed,false);
 find('[data-remove-ask]').click();find('[data-remove-mine]').click();await tick();
 assert.equal(w.location.hash,'#mes-demandes');
 const actions=calls.filter(c=>c.name==='site_support_my_remove');
 assert.equal(actions.length,1);
 assert.deepEqual({...actions[0].args},{p_id:'fiche',p_version:'v7',p_confirm_number:7});
 assert.match(find('dialog.contact-dialog').textContent,/n°7 supprimée de ta liste.*Aucune demande/s);
 assert.equal(find('[data-contact-ticket]'),null);
 assert.equal(find('[data-contact-reply]'),null);
});
test('E5 • une ancienne confirmation ne suit pas le changement de compte',async t=>{
 const {go,find,handlers,change,advance,w}=await navigation(t);
 const pending=deferred();
 const ticket={id:'fiche',number:7,status:'resolved',area:'site',topic:'suggestion',removal_version:'v7',conversation:{items:[]}};
 handlers.site_support_my_requests=()=>({data:{items:[ticket]}});
 handlers.site_support_my_detail=()=>({data:ticket});
 handlers.site_support_my_remove=()=>pending.promise;
 await go('#mes-demandes');find('[data-contact-ticket]').click();await tick();
 find('[data-remove-ask]').click();find('[data-remove-mine]').click();await tick();
 handlers.site_support_my_requests=()=>({data:{items:[]}});
 change('autre');await advance(0);await tick();
 pending.resolve({data:{id:'fiche',action:'remove'}});await tick();
 assert.doesNotMatch(find('dialog.contact-dialog').textContent,/n°7|supprimée de ta liste/);
 assert.equal(find('[data-remove-ask]'),null);
 assert.equal(w.SiteContact.busy,false);
});
