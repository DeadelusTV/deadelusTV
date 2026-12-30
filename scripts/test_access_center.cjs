const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const tick=()=>new Promise(r=>setTimeout(r,12));
const registry=()=>({version:'revision-1',categories:[{id:'site',label:'Le site',sections:[{id:'demandes',label:'Demandes',permissions:[{code:'site.demandes.traiter',label:'Traiter les demandes',connected:true}]},{id:'administration',label:'Administration',permissions:[{code:'site.acces.gerer',label:'Administrer le site',connected:true}]}]},{id:'crew',label:'Crew’mong Us',sections:[{id:'roles',label:'Rôles',permissions:[{code:'crew.roles.helper',label:'Helper',connected:false}]}]}],people:[{id:'founder',name:'Fondateur',founder:true,rights:['site.acces.gerer','site.demandes.traiter'],member_version:'f1'},{id:'person',name:'Testeur',founder:false,rights:[],member_version:null}],matches:[]});
function setup({user='founder',staff=true,permissions=true,hash=''}={}){
 const dom=new JSDOM(read('public/admin/access-center.html'),{url:'https://preview.example/admin/access-center.html'+hash,runScripts:'outside-only'}),w=dom.window;let current=user;const calls=[],handlers={},caps={staff,permissions,new_count:2,updates_count:1,my_unread:0},model=registry();
 Object.defineProperty(w.crypto,'randomUUID',{value:randomUUID});w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 const client={auth:{async getUser(){return {data:{user:current?{id:current}:null}};}},async rpc(name,args){calls.push({name,args});if(handlers[name])return handlers[name](args);return {data:name==='site_support_access'?{...caps}:name==='site_access_registry_state'?structuredClone(model):name==='site_access_registry_command'?structuredClone({...model,version:'revision-2'}):name==='site_support_admin_list'?{items:[{id:'ticket',number:12,area:'tcg',topic:'bug',requester:'Joueur',status:'new'}],counts:{new:2,in_progress:0,resolved:0}}:name==='site_support_admin_detail'?{id:'ticket',number:12,area:'tcg',topic:'bug',version:'t1',status:'new',internal_note:'Note privée',conversation:{items:[{kind:'requester',author:'Joueur',body:'Bonjour, voici mon problème.'}]}}:null};}};
 w.DEADELUSTV_AUTH={async getClient(){return client;},signIn(){}};const script=w.document.createElement('script');script.dataset.contactHost='site';Object.defineProperty(w.document,'currentScript',{get:()=>script});if(user)w.localStorage.setItem('sb-supabase-auth-token','present');
 w.eval(read('public/assets/contact-centre.js'));w.eval(read('public/admin/access-center.js'));
 return {w,caps,calls,handlers,model,$:s=>w.document.querySelector(s),all:s=>[...w.document.querySelectorAll(s)],user(v){current=v;w.dispatchEvent(new w.Event('deadelustv:auth-change'));},close(){w.close();}};
}
function submit(s,selector,values){const f=s.$(selector);for(const [k,v] of Object.entries(values))f.elements[k].value=v;f.dispatchEvent(new s.w.Event('submit',{bubbles:true,cancelable:true}));}
test('Demandes reçues · copier un lien du joueur sans inclure la note interne',async t=>{
 const s=setup({user:'support',permissions:false,hash:'#demandes'});t.after(()=>s.close());
 const link='https://example.org/video?clip=1&vue=2';
 s.handlers.site_support_admin_detail=()=>({data:{
  id:'ticket',number:12,area:'tcg',topic:'other',status:'new',version:'v2',internal_note:'https://private.example.org/',
  conversation:{items:[{kind:'requester',body:'Voici la vidéo '+link}]}
 }});
 await tick();await tick();s.$('[data-contact-ticket]').click();await tick();
 let value;
 Object.defineProperty(s.w.navigator,'clipboard',{value:{writeText:async v=>{value=v;}}});
 const buttons=s.all('#requests-root [data-contact-copy]');assert.equal(buttons.length,1);
 buttons[0].click();await tick();
 assert.equal(value,link);assert.equal(s.$('#requests-root .contact-copy [role=status]').textContent,'Lien copié');
});

test('a site notification opens only its requested support conversation',async t=>{
 const id=randomUUID(),s=setup({hash:'#demandes-reponses/'+id,permissions:false});
 t.after(()=>s.close());await tick();await tick();
 assert.deepEqual(s.calls.filter(c=>c.name==='site_support_admin_detail').map(c=>c.args.p_id),[id]);
 assert.ok(s.$('#requests-root [name=reply]'));
});
test('Demandes reçues · fiche commune sans responsable ni identifiant technique, historique conservé',async t=>{
 const s=setup({user:'support',permissions:false,hash:'#demandes'});t.after(()=>s.close());
 const id=randomUUID(),dedicated='Compte dédié · '+id;
 s.handlers.site_support_admin_detail=()=>({data:{
  id:'ticket',number:42,area:'tcg',topic:'other',requester:'Joueur fictif',status:'in_progress',version:'v2',
  assigned_to:dedicated,internal_note:'Note de test',
  history:[{actor:dedicated,status:'in_progress',note:'Note de test'},{actor:'Iris',status:'new'}],
  conversation:{community:{login:'aurore',display_name:'Aurore'},items:[
   {kind:'requester',author:'Joueur fictif',body:'Essai de réponse'},
   {kind:'staff',author:dedicated,body:'Message du panneau dédié'},
   {kind:'staff',author:'Iris',body:'Réponse du Support'}
  ]}
 }});
 await tick();await tick();s.$('[data-contact-ticket]').click();await tick();
 const root=s.$('#requests-root');
 assert.match(root.textContent,/En cours · Joueur fictif · Viewer/);
 assert.match(root.textContent,/Communauté · @aurore · Aurore/);
 assert.doesNotMatch(root.textContent,/Prise en charge|Compte dédié|Attribuer à/);
 assert.ok(!root.innerHTML.includes(id));
 assert.deepEqual(s.all('.contact-conversation strong').map(el=>el.textContent),['Joueur fictif','Administration','Iris']);
 assert.match(s.$('.contact-history').textContent,/Administration · En cours.*Note de test.*Iris · Nouvelle/);
 assert.equal(s.$('[name=note]').value,'Note de test');
 assert.equal(s.calls.some(c=>c.name==='site_access_registry_state'),false);
});
test('Demandes reçues · les cases restent compactes et les deux options de réponse restent exclusives',async t=>{
 const s=setup({user:'support',permissions:false,hash:'#demandes'});t.after(()=>s.close());
 const d=s.w.document;
 for(const link of d.querySelectorAll('link[rel=stylesheet]')){
  const style=d.createElement('style');style.textContent=read('public'+new URL(link.href).pathname);d.head.append(style);
 }
 await tick();await tick();s.$('[data-contact-ticket]').click();await tick();
 const options=s.all('.contact-reply-options label');
 assert.equal(options.length,2);
 for(const label of options){
  const input=label.querySelector('input[type=checkbox]'),style=s.w.getComputedStyle(input);
  assert.equal(s.w.getComputedStyle(label).display,'flex');
  assert.match(style.width,/^\d+px$/);
  assert.ok(parseInt(style.width)>=16&&parseInt(style.width)<=22);
  assert.equal(style.height,style.width);
 }
 const draft=s.$('[name=reply]');draft.value='Brouillon de test';draft.dispatchEvent(new s.w.Event('input',{bubbles:true}));
 options[0].click();assert.ok(s.$('[name=awaiting]').checked);
 s.all('.contact-reply-options label')[1].click();
 assert.ok(s.$('[name=resolve]').checked);assert.ok(!s.$('[name=awaiting]').checked);
 assert.equal(s.$('[name=reply]').value,'Brouillon de test');
 assert.equal(s.calls.some(c=>c.name==='site_support_admin_reply'),false);
});
function grant(s,person,code){const el=s.$('[data-person="'+person+'"][data-grant="'+code+'"]');el.checked=!el.checked;el.dispatchEvent(new s.w.Event('change',{bubbles:true}));}
test('the recovered V2 page has a common auth shell, three tabs and shared contact assets',async()=>{
 const s=setup();try{await tick();await tick();const ids=s.all('[id]').map(e=>e.id);assert.equal(new Set(ids).size,ids.length);assert.equal(s.all('[data-tab]').length,3);for(const name of ['signin','signout','toggle','menu','status','note','news-link','journal-link','crew-link'])assert.ok(s.$('#site-account-'+name));assert.doesNotMatch(read('public/admin/access-center.js'),/createClient\s*\(|localStorage\.setItem|service_role|sb_secret_/);assert.match(read('public/index.html'),/data-contact-admin-page="admin\/access-center.html"/);}finally{s.close();}
});
test('anonymous and non-staff visitors never retrieve the registry or requests',async()=>{for(const options of [{user:null},{staff:false,permissions:false}]){const s=setup(options);try{await tick();await tick();assert.equal(s.$('#access-panel').hidden,true);assert.equal(s.calls.some(c=>c.name==='site_access_registry_state'||c.name==='site_support_admin_list'),false);assert.match(s.$('#access-gate').textContent,options.user===null?/Connectez-vous/:/réservé/);}finally{s.close();}}});
test('managers see real Site rights, protected founders and preparatory module columns',async()=>{const s=setup();try{await tick();await tick();assert.equal(s.$('#access-panel').hidden,false);assert.equal(s.$('[data-tab=acces]').hidden,false);assert.ok(s.$('[data-person=founder][data-grant="site.acces.gerer"]').disabled);assert.equal(s.$('[data-person=founder][data-grant="crew.roles.helper"]').disabled,false);assert.match(s.$('#rights-tables').textContent,/Actif/);assert.match(s.$('#rights-tables').textContent,/En préparation/);assert.equal(s.$('#request-count').textContent,'3');}finally{s.close();}});
test('support-only staff see the integrated request inbox and never load access management',async()=>{const s=setup({user:'support',permissions:false});try{await tick();await tick();assert.equal(s.$('[data-tab=acces]').hidden,true);assert.equal(s.$('[data-tab=configuration]').hidden,true);assert.equal(s.$('#requests').hidden,false);assert.equal(s.$('dialog').open,false);assert.ok(s.$('#requests-root [data-contact-status=new]'),s.$('#requests-root').innerHTML+JSON.stringify(s.calls));assert.equal(s.calls.some(c=>c.name==='site_access_registry_state'),false);s.$('#requests-root [data-contact-ticket]').click();await tick();assert.ok(s.$('#requests-root [data-contact-reply]'));assert.match(s.$('#requests-root').textContent,/Note privée/);}finally{s.close();}});
test('an uncertain grant is retried with the same operation key and cannot launch a second write',async()=>{const s=setup();try{await tick();await tick();let n=0;s.handlers.site_access_registry_command=()=>++n===1?{error:{message:'Réseau incertain'}}:{data:registry()};grant(s,'person','site.demandes.traiter');await tick();assert.ok(s.$('[data-retry]'));assert.equal(s.$('[data-person=person][data-grant="crew.roles.helper"]').disabled,true);s.$('[data-retry]').click();await tick();const writes=s.calls.filter(c=>c.name==='site_access_registry_command');assert.equal(writes.length,2);assert.equal(writes[0].args.p_request,writes[1].args.p_request);assert.equal(writes[0].args.p_payload.member_version,null);assert.equal(writes[0].args.p_payload.enabled,true);assert.equal(s.$('[data-retry]'),null);}finally{s.close();}});
test('configuration creates a preparatory permission and registered-account search adds a real user',async()=>{const s=setup();try{await tick();await tick();s.$('[data-tab=configuration]').click();submit(s,'#add-permission',{section_ref:'crew/roles',label:'Lecture',code:'crew.roles.read'});await tick();let write=s.calls.filter(c=>c.name==='site_access_registry_command').at(-1);assert.equal(write.args.p_action,'add_permission');assert.equal(write.args.p_payload.section_id,'roles');assert.equal('connected' in write.args.p_payload,false);
 s.$('[data-tab=acces]').click();s.handlers.site_access_registry_state=()=>({data:{...registry(),matches:[{user_id:'real-id',name:'<img src=x>'}]}});submit(s,'#person-search',{search:'autre'});await tick();assert.equal(s.$('#people-results img'),null);assert.ok(s.$('[data-add-person="real-id"]'));s.$('[data-add-person="real-id"]').click();await tick();write=s.calls.filter(c=>c.name==='site_access_registry_command').at(-1);assert.equal(write.args.p_action,'add_person');assert.equal(write.args.p_payload.user_id,'real-id');}finally{s.close();}});
test('a request reply draft survives switching back to access management and background refresh',async()=>{const s=setup({hash:'#demandes-reponses'});try{await tick();await tick();assert.equal(s.calls.filter(c=>c.name==='site_support_admin_list').at(-1).args.p_updates,true);s.$('#requests-root [data-contact-ticket]').click();await tick();const field=s.$('#requests-root [name=reply]');field.value='Réponse en cours';field.dispatchEvent(new s.w.Event('input',{bubbles:true}));s.$('[data-tab=acces]').click();s.$('[data-tab=demandes]').click();assert.equal(s.$('#requests-root [name=reply]').value,'Réponse en cours');await s.w.SiteContact.refresh();assert.equal(s.$('#requests-root [name=reply]').value,'Réponse en cours');}finally{s.close();}});
test('logout drops a late registry result and clears all private account data',async()=>{const s=setup();try{await tick();await tick();let release;s.handlers.site_access_registry_state=()=>new Promise(r=>release=r);submit(s,'#person-search',{search:'test'});await tick();s.user(null);release({data:{...registry(),people:[{id:'private-id',name:'Contenu privé ancien compte',rights:[]}]}});await tick();await tick();assert.equal(s.$('#access-panel').hidden,true);assert.equal(s.$('#rights-tables').textContent,'');assert.equal(s.w.document.body.textContent.includes('Contenu privé ancien compte'),false);assert.equal(s.$('#search-name').value,'');}finally{s.close();}});
test('losing management rights clears the registry while keeping the requests workspace',async()=>{const s=setup();try{await tick();await tick();s.caps.permissions=false;await s.w.SiteContact.refresh();await tick();assert.equal(s.$('[data-tab=acces]').hidden,true);assert.equal(s.$('#rights-tables').textContent,'');assert.equal(s.$('#requests').hidden,false);s.caps.staff=false;await s.w.SiteContact.refresh();await tick();assert.equal(s.$('#access-panel').hidden,true);assert.equal(s.$('#requests-root').textContent,'');}finally{s.close();}});
