'use strict';
const test=require('node:test'),assert=require('node:assert/strict');const{page,read,ids,codes,rows,tick,until}=require('./helpers/portal-dcg-dom.cjs');

test('Les DCG · Tab et Maj + Tab révèlent uniquement le bord masqué et le contour',async t=>{
 const s=page({user:null});
 t.after(()=>s.close());
 await until(()=>s.d.querySelectorAll('[data-discovery-dcg]').length===2);
 const rail=s.d.querySelector('.portal-ticker'),[first,second]=rail.querySelectorAll('[data-discovery-dcg]');
 const positions=[[first,26,286],[second,302,441]];
 let keyboard=true;
 rail.getBoundingClientRect=()=>({left:18,right:372});
 for(const [el,left,right] of positions){
  // jsdom ne simule ni la géométrie du bandeau ni la modalité clavier de Chrome.
  const matches=el.matches.bind(el);
  el.matches=selector=>selector===':focus-visible'?keyboard&&s.d.activeElement===el:matches(selector);
  el.style.outlineWidth='2px';el.style.outlineOffset='4px';
  el.getBoundingClientRect=()=>({left:left-rail.scrollLeft,right:right-rail.scrollLeft});
 }
 first.focus();assert.equal(rail.scrollLeft,0);
 second.focus();assert.equal(rail.scrollLeft,75);
 first.focus();assert.equal(rail.scrollLeft,2);
 assert.equal(s.w.scrollY,0);
 assert.equal(s.d.activeElement,first);
 keyboard=false;second.focus();assert.equal(rail.scrollLeft,2);
 assert.ok([...rail.querySelectorAll('[aria-hidden] a')].every(a=>a.tabIndex===-1));
});

test('Aller au contenu conserve l’adresse du DCG et son historique au clavier',async t=>{
 for(const [hash,user] of [['#tcg/regles',ids.shared],['#tcg/mon-compte/cartes',ids.shared],['#tcg/rejoindre/'+codes.a,null]]){
  const s=page({search:'?origine=local',hash,user}),{d,w}=s;
  t.after(()=>s.close());
  await tick();
  assert.equal(w.location.hash,hash);
  const link=d.querySelector('a.skip'),length=w.history.length;
  const click=new w.MouseEvent('click',{bubbles:true,cancelable:true,detail:0});
  link.focus();link.dispatchEvent(click);
  assert.ok(click.defaultPrevented);
  assert.equal(d.activeElement.id,'main-content');
  assert.equal(w.location.hash,hash);
  assert.equal(w.location.search,'?origine=local');
  assert.equal(w.history.length,length);
 }
});

test('portal tab titles follow each route without restoring a redundant profile heading',async()=>{
 const s=page()
 try{
  for(const [path,title] of [
   ['','DCG — DeadelusTV'],['/regles','Les règles du jeu — DCG'],['/mon-compte','Mon compte — DCG'],
   ['/mon-compte/constellations','Mes constellations — DCG'],['/mon-compte/cartes','Toutes mes cartes — DCG'],
   ['/collections-communes','Collections communes — DCG']
  ]){
   if(path)await s.go('#tcg'+path)
   await until(()=>s.d.title===title)
   if(path.includes('mon-compte'))assert.equal(s.d.querySelector('#tcg-title').textContent,'ESPACE PERSONNEL')
   if(path==='/regles'){
    const help=s.d.querySelector('.portal-faq details:last-child')
    assert.match(help.textContent,/Mon profil.*Soutenir le DCG.*Résilier l’abonnement/)
    assert.equal(help.querySelector('form,button'),null)
   }
  }
  await s.go('#accueil')
  assert.match(s.d.title,/^DeadelusTV — /)
 }finally{s.close()}
})
test('common heading retains its id and keyboard focus while the catalogue arrives',async()=>{
 let release
 const s=page({hash:'#tcg/collections-communes',rpc:(name,args,normal)=>
  name==='tcg_common_catalogue'?new Promise(resolve=>{release=()=>resolve(normal(name,args))}):normal(name,args)})
 try{
  await until(()=>release)
  const title=s.d.getElementById('tcg-title')
  title.focus()
  release()
  await until(()=>s.d.querySelector('[data-common-purchase] select'))
  assert.equal(s.d.getElementById('tcg-title'),title)
  assert.equal(s.d.activeElement,title)
  assert.equal(s.d.querySelectorAll('#tcg-title').length,1)
 }finally{s.close()}
})
test('a late profile response keeps the selected link in the right group of tabs',async()=>{
 let release
 const waiting=new Promise(resolve=>{release=resolve})
 const s=page({hash:'#tcg/mon-compte/constellations',getUser:()=>waiting})
 try{
  const selector='.portal-profile-views a[href="#tcg/mon-compte/cartes"]'
  await until(()=>s.d.querySelector(selector))
  s.d.querySelector(selector).focus()
  release({data:{user:{id:ids.shared}},error:null})
  await until(()=>s.d.querySelector('#dcg-profile-root h2'))
  assert.equal(s.d.activeElement,s.d.querySelector(selector))
 }finally{s.close()}
})
test('a late profile response restores the common link only after it becomes available',async()=>{
 let release
 const waiting=new Promise(resolve=>{release=resolve})
 const s=page({hash:'#tcg/mon-compte',getUser:()=>waiting})
 try{
  const selector='.dcg-portal-nav [data-common-link]:not([hidden])'
  await until(()=>s.d.querySelector(selector))
  s.d.querySelector(selector).focus()
  release({data:{user:{id:ids.shared}},error:null})
  await until(()=>s.d.querySelector('[data-portal-stats]'))
  await tick()
  assert.equal(s.d.activeElement,s.d.querySelector(selector))
 }finally{s.close()}
})
test('general level hint opens and dismisses without claiming or replacing an available reward',async()=>{
 const s=page()
 try{
  await until(()=>s.d.querySelector('[data-xp-info]'))
  const info=s.d.querySelector('[data-xp-info]')
  assert.equal(info.getAttribute('aria-expanded'),'false')
  assert.match(info.textContent,/Prochaine récompense/)
  info.focus()
  info.click()
  assert.equal(info.getAttribute('aria-expanded'),'true')
  info.dispatchEvent(new s.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
  assert.equal(info.getAttribute('aria-expanded'),'false')
  assert.equal(s.d.activeElement,info)
  info.click()
  s.d.querySelector('[data-portal-search-open]').focus()
  assert.equal(info.getAttribute('aria-expanded'),'false')
  const claim=s.w.DCGXP.markup({total:30,level:0},{scope:'general',compact:true,showHint:true,interactive:true})
  assert.match(claim,/data-xp-claim="general"/)
  assert.doesNotMatch(claim,/data-xp-info/)
 }finally{s.close()}
})
test('personal links distinguish preparation, pending Viewers and an already launched community',async()=>{
 for(const user of [ids.ownerA,ids.onlyA]){
  const s=page({user,memberships:[{...rows[0],owner:user===ids.ownerA,launched:false}]})
  try{
   await until(()=>s.d.querySelector('[data-dcg]'))
   s.d.querySelector('[data-dcg]').click()
   await until(()=>s.frames[0]?.location.href.includes('#/'))
   const [route,query]=new URL(s.frames[0].location.href).hash.split('?')
   assert.equal(route,user===ids.ownerA?'#/streamer':'#/profil')
   const p=new URLSearchParams(query)
   if(user===ids.ownerA){assert.equal(p.get('commencer'),'1');assert.equal(p.has('chaine'),false)}
   else assert.equal(p.get('chaine'),codes.a)
   assert.equal(s.navigations.length,0)
  }finally{s.close()}
 }
})
test('membership retry replaces the outage with a genuine empty directory without another sign-in',async()=>{
 let offline=true
 const s=page({memberships:[],rpc:(n,a,normal)=>offline&&a.p_action==='memberships'?{error:Error('offline')}:normal(n,a)})
 try{
  await until(()=>s.d.querySelector('[data-spaces-retry]'))
  offline=false
  s.d.querySelector('[data-spaces-retry]').click()
  await until(()=>s.d.querySelector('[data-portal-spaces]').textContent.includes('aucun DCG à ton actif'))
  assert.equal(s.signed,0)
  await s.go('#tcg/mon-compte')
  await until(()=>s.d.querySelector('[data-general-xp-details]')?.textContent.includes('Rejoins un DCG'))
  assert.equal(s.d.querySelector('[data-xp-retry]'),null)
 }finally{s.close()}
})
test('closed registration returns to the searchable directory and failed reads can be retried',async()=>{
 let offline=true
 const s=page({user:null,hash:'#tcg/rejoindre/'+codes.a,rpc:(n,a,normal)=>{
  if(n==='tcg_dcg_invitation_by_code')return{data:{...rows[0],registration_open:false}}
  if(n==='tcg_portal_directory'&&offline)return{error:Error('offline')}
  return normal(n,a)
 }})
 try{
  await until(()=>s.d.querySelector('[data-portal-search-open]'))
  s.d.querySelector('[data-portal-search-open]').click()
  await until(()=>s.d.querySelector('[data-directory-retry]'))
  offline=false;s.d.querySelector('[data-directory-retry]').click()
  await until(()=>s.d.querySelector('[data-portal-search-result]'))
  assert.equal(s.signed,0)
  assert.ok(!s.calls.some(c=>c.name.includes('join')))
 }finally{s.close()}
})
test('an absent Twitch session prompts sign-in on the account page, a verification outage offers a retry',async()=>{
 for(const [name,status,missing] of [['AuthSessionMissingError',400,true],['AuthRetryableFetchError',503,false]]){
  const s=page({hash:'#tcg/mon-compte',user:null,getUser:async()=>({data:{user:null},error:{name,status}})})
  try{
   const root=s.d.querySelector('#dcg-portal-root')
   await until(()=>root.querySelector('[data-portal-login],[data-portal-account-retry]'))
   assert.equal(Boolean(root.querySelector('[data-portal-login]')),missing)
   assert.equal(Boolean(root.querySelector('[data-portal-account-retry]')),!missing)
   assert.equal(root.querySelector('[data-support-visibility]'),null)
   assert.equal(s.signed,0)
  }finally{s.close()}
 }
})
test('support display is read only on demand and a stale or unconfirmed update is never presented as saved',async()=>{
 const s=page({hash:'#tcg/mon-compte'})
 try{
  s.w.eval(read('public/assets/paypal-navigation.js'))
  s.w.eval(read('public/assets/paypal-support.js'))
  const calls=[]
  let release
  s.w.fetch=async (url,options)=>{
   const input=JSON.parse(options.body);calls.push(input)
   if(calls.length===3)return {status:409}
   if(calls.length===4)await new Promise(r=>release=r)
   return {status:200,json:async()=>({checkoutMode:'monthly',ownerId:ids.shared,subscriptionAmount:'1.00',items:[],visibility:{visible:false,version:calls.length-1}})}
  }
  await until(()=>s.d.querySelector('[data-support-visibility]'))
  const panel=s.d.querySelector('[data-support-visibility]'),box=panel.querySelector('input')
  assert.equal(calls.length,0)
  assert.equal(box.defaultChecked,true)
  panel.open=true
  await until(()=>!box.disabled)
  assert.equal(box.checked,true)
  assert.doesNotMatch(panel.textContent,/cochée par défaut|Décoche-la pour masquer/)
  box.click()
  await until(()=>!box.disabled)
  assert.equal(box.checked,false)
  assert.deepEqual(calls,[{action:'state',afterApproval:true},{action:'visibility',visible:false,version:0}])
  box.click()
  await until(()=>!panel.querySelector('button').hidden)
  assert.ok(box.disabled)
  assert.match(panel.textContent,/non confirmée/)
  panel.querySelector('button').click()
  await until(()=>release)
  await s.auth(null)
  release();await tick()
  assert.equal(s.d.querySelector('[data-support-visibility]'),null)
  assert.ok(calls.every(c=>['state','visibility'].includes(c.action)))
 }finally{s.close()}
})
test('a saved opt-out takes precedence over the checked default when reopening the profile',async()=>{
 const s=page({hash:'#tcg/mon-compte'})
 try{
  s.w.eval(read('public/assets/paypal-navigation.js'))
  s.w.eval(read('public/assets/paypal-support.js'))
  const calls=[]
  s.w.fetch=async (url,options)=>{
   calls.push(JSON.parse(options.body))
   return {status:200,json:async()=>({checkoutMode:'monthly',ownerId:ids.shared,subscriptionAmount:'1.00',items:[],visibility:{visible:false,version:1}})}
  }
  await until(()=>s.d.querySelector('[data-support-visibility]'))
  const panel=s.d.querySelector('[data-support-visibility]'),box=panel.querySelector('input')
  panel.open=true
  await until(()=>!box.disabled)
  assert.equal(box.checked,false)
  assert.doesNotMatch(panel.textContent,/cochée par défaut/)
  assert.deepEqual(calls,[{action:'state',afterApproval:true}])
 }finally{s.close()}
})
test('both constellation views keep the tabs directly below ESPACE PERSONNEL during and after sign-in checks',async()=>{
 const s=page({hash:'#tcg/mon-compte'})
 try{
  const root=s.d.querySelector('#dcg-portal-root')
  const checkHeader=()=>{
   assert.equal(root.querySelectorAll('h1').length,1)
   const heading=root.querySelector('#tcg-title.portal-account-heading')
   assert.equal(heading.textContent,'ESPACE PERSONNEL')
   assert.ok(heading.nextElementSibling.matches('.portal-profile-tabs'))
   assert.doesNotMatch(root.textContent,/Ton profil et tes constellations|Bienvenue /)
  }
  await until(()=>root.querySelector('[data-support-visibility]'))
  checkHeader()
  const getUser=s.raw.auth.getUser
  for(const view of ['constellations','cartes']){
   let resume
   const pending=new Promise(resolve=>{resume=resolve})
   s.raw.auth.getUser=async()=>{await pending;return getUser()}
   root.querySelector('a[href="#tcg/mon-compte/'+view+'"]').click()
   await until(()=>root.querySelector('.portal-availability')&&root.querySelector('.portal-profile-views [aria-current]')?.hash==='#tcg/mon-compte/'+view)
   checkHeader()
   resume()
   await until(()=>root.querySelector('#dcg-profile-root'))
   checkHeader()
   assert.equal(root.querySelector('.dcg-portal-nav a[href="#tcg/mon-compte"]').textContent,'Mon compte')
   assert.equal(root.querySelectorAll('.portal-profile-tabs a').length,2)
   assert.equal(root.querySelectorAll('.portal-profile-views a').length,2)
  }
 }finally{s.close()}
})
test('new constellation links keep possession filters, existing catalogue bookmarks remain supported',async()=>{
 const s=page({hash:'#tcg/mon-compte/constellations'})
 try{
  await until(()=>s.d.querySelector('a[href*="#/constellation?"]'))
  assert.equal(s.d.querySelector('a[href*="#/catalogue?"]'),null)
  assert.equal(s.d.querySelector('#tcg-title').textContent,'ESPACE PERSONNEL')
  for(const name of ['catalogue','constellation']){
   const href=s.w.DCGSession.href(ids.a,name,{dcgCode:codes.a,collection:ids.b,possession:'owned',secret:'ignored'})
   assert.equal(new URL(href).hash,'#/'+name+'?chaine='+codes.a+'&collection='+ids.b+'&possession=owned')
  }
 }finally{s.close()}
})

test('home preserves the existing hero, Pass placement and actual registry; no historical fallback',async()=>{const s=page();try{await until(()=>s.d.querySelectorAll('[data-dcg]').length===2);const root=s.d.querySelector('#dcg-portal-root');assert.match(root.textContent,/Collectionne les Communautés Twitch/);assert.equal(root.querySelectorAll('.portal-role-card').length,2);assert.equal(root.querySelectorAll('[data-dcg]').length,2);assert.ok(root.querySelector('#daily-pass-root').compareDocumentPosition(root.querySelector('#dcg-annuaire'))&4);assert.ok(s.calls.some(c=>c.name==='tcg_portal_directory'));assert.ok(s.calls.some(c=>c.name==='tcg_portal'&&c.args.p_action==='memberships'));assert.doesNotMatch(read('public/modules/dcg/config.js'),/99977368|accountSpaceId|spaces:|discoveryOwner|deadelustv['"]/i);}finally{s.close();}});
test('Mes DCG is personal, never joins through a read and does not require creating a card',async()=>{const s=page({user:ids.onlyA});try{await until(()=>s.d.querySelectorAll('[data-dcg]').length===1);assert.equal(s.d.querySelector('[data-dcg]').dataset.dcg,ids.a);assert.ok(!s.calls.some(c=>c.name==='tcg_ensure_my_viewer'||c.args.p_action==='join'));await until(()=>s.d.querySelectorAll('[data-discovery-dcg]').length===2);}finally{s.close();}});
test('a guest or expired OAuth return shows level zero and offers Twitch sign-in',async()=>{
 for(const search of ['', '?code=expired']){
  const s=page({user:null,search});
  try{
   const host=s.d.querySelector('[data-general-xp]');
   await until(()=>!host.hidden&&s.d.querySelectorAll('[data-discovery-dcg]').length===2);
   assert.equal(host.querySelector('.dcg-xp__number').textContent,'0');
   assert.equal(host.querySelector('.dcg-xp--compact').dataset.xpProgress,'0');
   assert.equal(host.querySelector('[data-xp-retry],[data-xp-claim]'),null);
   assert.equal(s.d.querySelectorAll('[data-dcg]').length,0);
   assert.ok(!s.calls.some(c=>['memberships','general_xp','claim_general_xp'].includes(c.args?.p_action)));
   const login=s.d.querySelector('#dcg-annuaire [data-portal-login]');
   assert.equal(login.textContent,'Se connecter avec Twitch');
   login.click();
   assert.equal(s.signed,1);
  }finally{s.close();}
 }
});
test('signed-in progress replaces the zero medal and sign-out restores it',async()=>{
 const s=page({user:null});
 try{
  const host=s.d.querySelector('[data-general-xp]');
  const level=()=>host.querySelector('.dcg-xp__number')?.textContent;
  assert.equal(level(),'0');
  await s.auth(ids.ownerA);
  await until(()=>level()==='2');
  assert.ok(s.calls.some(c=>c.args?.p_action==='general_xp'));
  await s.auth(null);
  assert.equal(level(),'0');
  assert.equal(host.querySelector('[data-xp-retry],[data-xp-claim]'),null);
 }finally{s.close();}
});
test('sign-out stops private XP reads while the old SDK session is still available',async()=>{
 let pendingRead=false,finishRead;
 const delayedResult=new Promise(resolve=>{finishRead=resolve;});
 const s=page({user:ids.ownerA,rpc:(n,a,normal)=>{
  if(pendingRead&&a.p_action==='general_xp')return delayedResult;
  return normal(n,a);
 }});
 try{
  const host=s.d.querySelector('[data-general-xp]');
  const level=()=>host.querySelector('.dcg-xp__number')?.textContent;
  const xpReads=()=>s.calls.filter(c=>c.args?.p_action==='general_xp').length;
  await until(()=>level()==='2');
  const previous=xpReads();
  pendingRead=true;
  s.w.dispatchEvent(new s.w.Event('focus'));
  await until(()=>xpReads()>previous);
  const reads=xpReads(),auth=s.w.DEADELUSTV_AUTH;
  s.w.DEADELUSTV_AUTH={...auth,signingOut:true,userId:null};
  s.w.dispatchEvent(new s.w.CustomEvent('deadelustv:auth-change',{detail:{authenticated:false,userId:null}}));
  assert.equal(level(),'0');
  assert.equal((await s.raw.auth.getSession()).data.session.user.id,ids.ownerA);
  assert.ok(s.w.localStorage.getItem('sb-supabase-auth-token'));
  s.w.dispatchEvent(new s.w.Event('focus'));
  await tick();
  assert.equal(xpReads(),reads);
  assert.equal(level(),'0');

  await s.raw.auth.signOut();
  s.w.localStorage.removeItem('sb-supabase-auth-token');
  s.w.DEADELUSTV_AUTH=auth;
  finishRead({data:null,error:{message:'Session terminée'}});
  s.w.dispatchEvent(new s.w.Event('focus'));
  await tick();
  assert.equal(level(),'0');
  assert.equal(host.querySelector('[data-xp-retry]'),null);
  assert.equal(s.d.querySelector('#dcg-annuaire [data-portal-login]').textContent,'Se connecter avec Twitch');
 }finally{s.close();}
});
test('an XP read failure has a retry in the account profile but none on the portal home',async()=>{
 const s=page({user:ids.ownerA,rpc:(n,a,normal)=>
  a.p_action==='general_xp'?{data:null,error:{message:'Indisponible'}}:normal(n,a)});
 try{
  await until(()=>s.d.querySelector('[data-general-xp] .dcg-xp-pass__error'));
  assert.equal(s.d.querySelector('[data-xp-retry]'),null);
  await s.go('#tcg/mon-compte');
  await until(()=>s.d.querySelector('[data-general-xp-details] [data-xp-retry]'));
  assert.equal(s.d.querySelectorAll('[data-xp-retry]').length,1);
 }finally{s.close();}
});
test('empty and unavailable directory never invent a central community',async()=>{for(const fail of [false,true]){const s=page({user:null,directory:[],rpc:(n,a,normal)=>n==='tcg_portal_directory'?(fail?{data:null,error:Error('private diagnostic')}:{data:[],error:null}):normal(n,a)});try{await tick();assert.equal(s.d.querySelectorAll('[data-discovery-dcg]').length,0);assert.match(s.d.querySelector('#dcg-decouverte').textContent,fail?/indisponible/:/Aucune communauté/);assert.doesNotMatch(s.d.querySelector('#dcg-decouverte').textContent,/private diagnostic|DeadelusTV/);}finally{s.close();}}});
test('search is global, accent insensitive and keeps personal cards unchanged',async()=>{const s=page({user:ids.onlyA});try{await until(()=>s.d.querySelectorAll('[data-discovery-dcg]').length===2);s.d.querySelector('[data-portal-search-open]').click();const field=s.d.querySelector('[data-portal-search]');field.value='ETOILE';field.dispatchEvent(new s.w.Event('input',{bubbles:true}));assert.equal(s.d.querySelectorAll('[data-portal-search-result]').length,1);assert.match(s.d.querySelector('[data-portal-search-results]').textContent,/Étoile A/);assert.equal(s.d.querySelectorAll('[data-dcg]').length,1);assert.equal(s.d.querySelector('[data-portal-search]'),field);s.d.querySelector('[data-portal-search-close]').click();assert.equal(s.d.querySelector('dialog').open,false);}finally{s.close();}});
test('the rules card opens streamer search in place and loads the public directory', async () => {
 let finishDirectory;
 const s = page({hash: '#tcg/regles', user: null, rpc: (name, args, normal) =>
  name === 'tcg_portal_directory' ? new Promise(resolve => {
   finishDirectory = () => resolve(normal(name, args));
  }) : normal(name, args)
 });
 try {
  const trigger = s.d.querySelector('.portal-rules-card[data-portal-rules-search]');
  const dialog = s.d.querySelector('[data-portal-search-dialog]');
  const faq = s.d.querySelector('.portal-faq details');
  assert.match(trigger.textContent, /Ton streamer/);
  assert.equal(dialog.open, false);
  assert.equal(finishDirectory, undefined);
  faq.open = true;

  trigger.click();
  const field = dialog.querySelector('[data-portal-search]');
  assert.equal(dialog.open, true);
  assert.equal(s.w.location.hash, '#tcg/regles');
  assert.equal(s.d.activeElement, field);
  await until(() => finishDirectory);
  field.value = 'ETOILE';
  field.dispatchEvent(new s.w.Event('input', {bubbles: true}));
  finishDirectory();

  const result = () => dialog.querySelector('[data-portal-search-result]');
  await until(result);
  assert.equal(dialog.querySelectorAll('[data-portal-search-result]').length, 1);
  assert.match(result().textContent, /Étoile A/);
  assert.equal(s.d.activeElement, field);
  dialog.querySelector('[data-portal-search-close]').click();
  assert.equal(dialog.open, false);
  assert.equal(s.d.activeElement, trigger);
  assert.equal(s.w.location.hash, '#tcg/regles');
  assert.equal(faq.open, true);

  trigger.click();
  result().click();
  await until(() => s.w.location.hash === '#tcg/rejoindre/' + codes.a);
  assert.equal(s.signed, 0);
 } finally { s.close(); }
});

test('all four rules actions open the existing search, with a profile destination only for the card',async()=>{
 for(const user of [null,ids.admin,ids.onlyA,ids.shared,ids.ownerA]){
  const s=page({hash:'#tcg/regles',user,directory:[rows[0],{...rows[1],launched:false}]});
  try{
   const cards=s.d.querySelectorAll('button.portal-rules-card');
   assert.deepEqual([...cards].map(c=>c.querySelector('.portal-rules-title').textContent),
    ['Connexion','Ton streamer','Ta propre carte','Commence à jouer','Rejoins d’autres communautés']);
   assert.match(cards[2].textContent,/facultative/);
   const dialog=s.d.querySelector('[data-portal-search-dialog]');
   const result=()=>dialog.querySelector('[data-portal-search-result="'+ids.b+'"]');
   for(const action of [...cards].slice(1).concat(s.d.querySelector('.portal-faq [data-portal-rules-search]'))){
    action.click();
    assert.equal(dialog.open,true);
    await until(result);
    const card=action===cards[2]||Boolean(action.closest('.portal-faq'));
    assert.match(result().textContent,/En préparation/);
    assert.doesNotMatch(dialog.querySelector('[data-portal-search-result="'+ids.a+'"]').textContent,/En préparation/);
    assert.equal(dialog.querySelector('#dcg-search-description').textContent.includes('ta carte'),card);
    assert.equal(new URL(result().href).hash,'#tcg/rejoindre/'+codes.b+(card?'/carte':''));
    assert.equal(s.w.location.hash,'#tcg/regles');
    dialog.querySelector('[data-portal-search-close]').click();
    assert.equal(s.d.activeElement,action);
   }
   assert.equal(s.signed,0);
   assert.equal(s.signedRequests.length+s.navigations.length+s.frames.length,0);
   assert.ok(!s.calls.some(c=>c.args.p_action==='join'));
  }finally{s.close();}
 }
});

test('connected rules entry returns to Mes DCG without another Twitch login',async()=>{
 const s=page({hash:'#tcg/regles',user:ids.shared});
 try{
  const card=s.d.querySelector('.portal-rules-card[data-portal-login]');
  assert.match(card.textContent,/Mes DCG/);
  card.click();
  await until(()=>s.d.querySelectorAll('[data-dcg]').length===2);
  assert.equal(s.w.location.hash,'#tcg');
  assert.equal(s.signed,0);
  assert.equal(s.navigations.length,0);
 }finally{s.close();}
});

test('card search opens the selected member profile and never creates a Viewer card for a member or owner',async()=>{
 for(const [user,code] of [[ids.shared,codes.b],[ids.onlyA,codes.a],[ids.ownerA,codes.a]]){
  const s=page({hash:'#tcg/rejoindre/'+code+'/carte',user});
  try{
   await until(()=>s.frames[0]?.location.href.startsWith('https://'));
   assert.equal(s.frames.length,1);
   const [path,query]=new URL(s.frames[0].location.href).hash.split('?');
   assert.equal(path,'#/profil');
   assert.equal(new URLSearchParams(query).get('chaine'),code);
   assert.equal(new URLSearchParams(query).has('carte'),false);
   assert.equal(s.signedRequests.length+s.navigations.length,0);
  }finally{s.close();}
 }
});

test('card choice keeps the login, registration and consent gates even without a short code',async()=>{
 for(const open of [false,true]){
  const s=page({hash:'#tcg/rejoindre/chaine/11001/carte',user:null,memberships:[],
   rpc:(name,args,normal)=>name==='tcg_portal_directory'?{data:[{...rows[0],registration_open:open}],error:null}:normal(name,args)});
  try{
   await tick();
   const root=s.d.querySelector('#dcg-portal-root');
   assert.match(root.textContent,open?/Connexion à Twitch/:/inscriptions de ce DCG sont fermées/);
   await s.auth(ids.onlyA);
   assert.equal(Boolean(root.querySelector('.portal-viewer-rule-text')),open);
   assert.equal(Boolean(root.querySelector('[data-portal-invitation-continue]')),open);
   assert.equal(s.signedRequests.length+s.navigations.length+s.frames.length,0);
  }finally{s.close();}
 }
});

test('a guest choosing their card goes through the normal invitation and still has to accept',async()=>{
 const s=page({hash:'#tcg/regles',user:null,memberships:[]});
 try{
  s.d.querySelector('.portal-rules-card[data-portal-rules-search="carte"]').click();
  const result=()=>s.d.querySelector('[data-portal-search-result="'+ids.b+'"]');
  await until(result);
  result().click();
  await until(()=>s.w.location.hash==='#tcg/rejoindre/'+codes.b+'/carte'&&s.d.querySelector('#dcg-portal-root [data-portal-login]'));
  s.d.querySelector('#dcg-portal-root [data-portal-login]').click();
  assert.equal(s.signed,1);
  await s.auth(ids.onlyA);
  assert.ok(s.d.querySelector('.portal-viewer-rule-text'));
  assert.equal(s.signedRequests.length+s.frames.length+s.navigations.length,0);
  s.d.querySelector('[data-portal-invitation-continue]').click();
  await until(()=>s.frames[0]?.location.href.startsWith('https://'));
  const [route,query]=new URL(s.frames[0].location.href).hash.split('?');
  assert.equal(route,'#/profil');
  assert.equal(new URLSearchParams(query).get('chaine'),codes.b);
  assert.equal(new URLSearchParams(query).get('carte'),'viewer');
  assert.deepEqual(s.signedRequests.map(r=>r.name),['tcg_dcg_join_by_code']);
 }finally{s.close();}
});

test('card invitation only accepts an exact suffix after a single code or channel',async()=>{
 for(const path of [codes.a+'/carte/extra',codes.b+'/profil','chaine/11001/carte/extra',ids.a+'/'+ids.ownerA+'/carte']){
  const s=page({hash:'#tcg/rejoindre/'+path});
  try{
   await tick();
   assert.match(s.d.querySelector('#dcg-portal-root').textContent,/Invitation indisponible/);
   assert.equal(s.signedRequests.length+s.frames.length+s.navigations.length,0);
  }finally{s.close();}
 }
});

test('a Viewer already registered before launch gets the promised profile rather than boosters',async()=>{
 const pending={...rows[0],launched:false};
 const s=page({hash:'#tcg/rejoindre/'+codes.a,user:ids.onlyA,memberships:[pending],
  rpc:(name,args,normal)=>name==='tcg_dcg_invitation_by_code'?{data:pending,error:null}:normal(name,args)});
 try{
  await until(()=>s.d.querySelector('[data-portal-invitation-continue]'));
  const action=s.d.querySelector('[data-portal-invitation-continue]');
  assert.equal(action.textContent,'Ouvrir mon profil');
  assert.match(s.d.querySelector('.portal-message').textContent,/boosters seront disponibles au lancement/);
  action.click();
  await until(()=>s.frames.length);
  assert.equal(new URL(s.frames[0].location.href).hash.split('?')[0],'#/profil');
  assert.equal(s.signedRequests.length+s.navigations.length,0);
 }finally{s.close();}
});

test('changing listing refreshes the cached directory and the open search after navigation',async()=>{
 let listed=true,reads=0;
 const listingRequests=[],directoryRequests=[];
 const directory=()=>({data:listed?rows:rows.slice(1),error:null});
 const s=page({user:ids.ownerA,rpc:(name,args,normal)=>{
  if(name==='tcg_portal_directory'){
   const reply=directory();
   return ++reads===1?reply:new Promise(resolve=>directoryRequests.push(()=>resolve(reply)));
  }
  if(name==='tcg_portal'&&args.p_action==='listing')return new Promise(resolve=>listingRequests.push(()=>{
   assert.equal(args.p_payload.dcg_id,ids.a);
   listed=args.p_payload.listed;
   resolve(normal(name,args));
  }));
  if(name==='tcg_portal'&&args.p_action==='memberships')return normal(name,args).then(reply=>{
   reply.data.data.items.forEach(row=>{row.listed=listed;});return reply;
  });
  return normal(name,args);
 }});
 const listingButton=()=>s.d.querySelector('[data-profile-list]');
 function openSearch(){
  s.d.querySelector('[data-portal-search-open]').click();
  const field=s.d.querySelector('[data-portal-search]');
  field.value='ETOILE';
  field.dispatchEvent(new s.w.Event('input',{bubbles:true}));
  return field;
 }
 const result=()=>s.d.querySelector('[data-portal-search-result="'+ids.a+'"]');
 const publicCard=()=>s.d.querySelector('[data-discovery-dcg="'+ids.a+'"]');
 const searchStatus=()=>s.d.querySelector('[data-portal-search-results]').textContent;
 try{
  await until(publicCard);
  await s.go('#tcg/mon-compte/constellations');
  await until(listingButton);
  assert.equal(listingButton().textContent,'Masquer de l’annuaire');
  listingButton().click();
  await until(()=>listingRequests.length===1);
  await s.go('#tcg');
  const hideSearch=openSearch();
  assert.ok(result());
  listingRequests[0]();
  await until(()=>directoryRequests.length===1);
  assert.match(searchStatus(),/Chargement de l’annuaire/);
  assert.equal(result(),null);
  directoryRequests[0]();
  await until(()=>searchStatus().includes('Aucun streamer'));
  assert.equal(hideSearch.value,'ETOILE');
  assert.equal(publicCard(),null);

  await s.go('#tcg/mon-compte/constellations');
  await until(listingButton);
  assert.equal(listingButton().textContent,'Afficher dans l’annuaire');
  listingButton().click();
  await until(()=>listingRequests.length===2);
  listingRequests[1]();
  await until(()=>listingButton()?.textContent==='Masquer de l’annuaire');
  await s.go('#tcg');
  await until(()=>directoryRequests.length===2);
  const showSearch=openSearch();
  assert.match(searchStatus(),/Chargement de l’annuaire/);
  directoryRequests[1]();
  await until(result);
  assert.ok(publicCard());
  assert.equal(s.d.activeElement,showSearch);
  assert.equal(showSearch.value,'ETOILE');
 }finally{s.close();}
});
test('registry, directory, search and return links display the canonical short scope',async()=>{
 const s=page({user:ids.onlyA,search:'?dcg_return='+ids.a});
 try{
  await until(()=>s.d.querySelector('[data-portal-return] a')&&s.d.querySelector('[data-dcg]')&&s.d.querySelector('[data-discovery-dcg]'));
  const member=s.d.querySelector('[data-dcg]'),directory=s.d.querySelector('[data-discovery-dcg="'+ids.a+'"]');
  assert.equal(new URL(member.href).hash,'#/boosters?chaine='+codes.a);
  assert.equal(new URL(directory.href).hash,'#tcg/rejoindre/'+codes.a);
  assert.equal(s.d.querySelector('[data-portal-return] a').href,member.href);
  assert.equal(new URL(s.w.location.href).searchParams.get('dcg_return'),codes.a);
  s.d.querySelector('[data-portal-search-open]').click();
  assert.equal(s.d.querySelector('[data-portal-search-result="'+ids.a+'"]').href,directory.href);
  assert.ok(s.calls.some(c=>c.name==='tcg_dcg_route_codes'&&c.args.p_dcg_ids.includes(ids.a)));
 }finally{s.close();}
});
test('a missing route migration retains the legacy URL without inventing codes',async()=>{
 const s=page({rpc:(name,args,normal)=>name==='tcg_dcg_route_codes'?{error:{code:'PGRST202'}}:normal(name,args)});
 try{
  await until(()=>s.d.querySelector('[data-dcg]')&&s.d.querySelector('[data-discovery-dcg]'));
  assert.equal(new URL(s.d.querySelector('[data-dcg="'+ids.a+'"]').href).hash,'#/boosters?dcg='+ids.a);
  assert.equal(new URL(s.d.querySelector('[data-discovery-dcg="'+ids.a+'"]').href).hash,'#tcg/rejoindre/chaine/11001');
 }finally{s.close();}
});
test('anonymous discovery opens the short invitation on the same portal tab',async()=>{
 const s=page({user:null});
 try{
  await until(()=>s.d.querySelector('[data-discovery-dcg="'+ids.a+'"]'));
  s.d.querySelector('[data-discovery-dcg="'+ids.a+'"]').click();
  await until(()=>s.d.querySelector('#dcg-portal-root h1')?.textContent.includes('Rejoindre Étoile A'));
  assert.equal(s.w.location.hash,'#tcg/rejoindre/'+codes.a);
  assert.equal(s.frames.length,0);
  assert.equal(s.signed,0);
  assert.ok(!s.calls.some(c=>c.name==='tcg_dcg_join_by_code'||c.args.p_action==='join'));
 }finally{s.close();}
});
test('stock, XP and live use each explicit DCG and preserve unknown live states',async()=>{const s=page();try{await until(()=>s.d.querySelector('[data-dcg="'+ids.a+'"] [data-portal-stock="alkahest"]')?.textContent==='200');await until(()=>s.d.querySelector('[data-dcg="'+ids.b+'"] [data-portal-stock="alkahest"]')?.textContent==='300');assert.equal(s.d.querySelector('[data-dcg="'+ids.a+'"] [data-portal-stock="booster"]').textContent,'7');assert.equal(s.d.querySelector('[data-dcg="'+ids.b+'"] [data-portal-stock="booster"]').textContent,'9');await until(()=>!s.d.querySelector('[data-dcg="'+ids.b+'"] [data-portal-live]').hidden);assert.equal(s.d.querySelector('[data-dcg="'+ids.a+'"] [data-portal-live]').hidden,true);assert.deepEqual(new Set(s.calls.filter(c=>c.args.p_rpc==='tcg_my_xp').map(c=>c.args.p_dcg_id)),new Set([ids.a,ids.b]));}finally{s.close();}});
test('profile shows five statistics and reuses the latest Pass streak for this account',async()=>{
 const s=page({hash:'#tcg/mon-compte'});
 try{
  await until(()=>s.d.querySelectorAll('.portal-stat-card').length===5);
  assert.equal(s.d.querySelectorAll('[data-general-xp]').length,1);
  const {view,onStreak}=s.passes.at(-1).opts;
  assert.equal(view,'details');
  const cards=[...s.d.querySelectorAll('.portal-stat-card')];
  const values=selector=>cards.map(card=>card.querySelector(selector).textContent.replace(/\s/g,' '));
  assert.deepEqual(values('strong'),['12','120','4','5','—']);
  onStreak(s.actor,{current:27,best:42});
  assert.deepEqual(values('strong'),['12','120','4','5','27']);
  assert.deepEqual(values('p'),['Nombre de Hits : 2','Alkahests obtenus par dissolution : 65','Nombre de cartes différentes : 29','Nombre d’Exclusives : 0','Record : 42']);
  const stats=s.d.querySelector('[data-portal-stats]');
  assert.doesNotMatch(stats.textContent,/Une carte différente correspond|Suivi des crédits et ouvertures|depuis le/);
  assert.doesNotMatch(stats.textContent,/Moyenne par jour/);
  assert.equal(s.calls.filter(c=>c.name==='tcg_portal_stats').length,1);
  onStreak(ids.onlyA,{current:100,best:200});
  assert.equal(values('strong')[4],'—');
  await s.auth(ids.onlyA);
  await until(()=>s.d.querySelector('[data-portal-streak]'));
  onStreak(s.actor,{current:100,best:200});
  assert.equal(s.d.querySelector('[data-portal-streak] strong').textContent,'—');
  await s.auth(null);
  assert.equal(s.d.querySelector('[data-portal-stats]'),null);
 }finally{s.close();}
});
test('profile retains an early Pass response and never invents missing counts during a rollout',async()=>{
 let resume;
 const waiting=new Promise(resolve=>{resume=resolve;});
 const s=page({hash:'#tcg/mon-compte',rpc:async(name,args,normal)=>{
  const reply=await normal(name,args);
  if(name==='tcg_portal_stats'){
   await waiting;
   delete reply.data.dissolved_alkahests;
   reply.data.distinct_cards=-1;
   reply.data.exclusive_cards='<b>42</b>';
  }
  return reply;
 }});
 try{
  await until(()=>s.passes.at(-1)?.opts.onStreak);
  s.passes.at(-1).opts.onStreak(s.actor,{current:0,best:8});
  resume();
  await until(()=>s.d.querySelector('[data-portal-streak]'));
  assert.deepEqual([...s.d.querySelectorAll('.portal-stat-card p')].map(p=>p.textContent.split(' ').pop()),['2','—','—','—','8']);
  assert.equal(s.d.querySelector('[data-portal-streak] strong').textContent,'0');
 }finally{resume();s.close();}
});
test('late membership cannot restore another account after signout',async()=>{let release;const s=page({rpc:(n,a,normal)=>n==='tcg_portal'&&a.p_action==='memberships'?new Promise(r=>release=r):normal(n,a)});try{await until(()=>release);await s.auth(null);release({data:{actor_id:ids.shared,data:{items:[s.rows[0]]}},error:null});await tick();assert.equal(s.d.querySelectorAll('[data-dcg]').length,0);assert.match(s.d.querySelector('#dcg-annuaire').textContent,/Connecte-toi/);}finally{s.close();}});
test('old Pass URL redirects home; profile and common routes are real and outside pages retain routing',async()=>{const s=page({hash:'#tcg/connexion-pass'});try{await tick();assert.equal(s.w.location.hash,'#tcg');for(const hash of ['#tcg/mon-compte','#tcg/mon-compte/constellations','#tcg/mon-compte/cartes','#tcg/collections-communes']){await s.go(hash);assert.equal(s.w.location.hash,hash);assert.equal(s.d.querySelector('[data-page="tcg"]').hidden,false);}for(const hash of ['#phasmophobia','#crewmongus','#jeux-de-role','#mentions-legales']){await s.go(hash);assert.equal(s.d.querySelector('[data-page="tcg"]').hidden,true);assert.equal(s.d.querySelector('#main-nav').classList.contains('is-open'),false);}}finally{s.close();}});
test('each home universe card is a single link to its original image destination', async () => {
  const s = page({hash: '#accueil'});
  try {
    const grid = s.d.querySelector('.universe-grid');
    const links = [...grid.querySelectorAll('a')];
    assert.deepEqual(links.map(a => a.getAttribute('href')), ['#phasmophobia', '#tcg', '#crewmongus', '#jeux-de-role']);
    assert.equal(grid.querySelector('.arrow-link'), null);
    assert.equal(links[2].querySelector('.universe-category').textContent.toUpperCase(), 'LES STATS DE NOS SOIRÉES');
    for (const link of links) {
      assert.equal(link.tabIndex, 0);
      assert.equal(link.target, '');
      assert.equal(s.d.getElementById(link.getAttribute('aria-labelledby')), link.querySelector('h3'));
      for (const selector of ['.art', '.universe-category', 'h3', 'p']) {
        assert.equal(link.querySelector(selector).closest('a'), link);
      }
      link.querySelector('p').click();
      await until(() => s.w.location.hash === link.hash);
      await s.go('#accueil');
    }
    assert.deepEqual(s.errors, []);
  } finally { s.close(); }
});

test('home universe cards follow only the mouse and reset even when a frame is pending', async () => {
  const s = page({hash: '#accueil'});
  try {
    const slots = [...s.d.querySelectorAll('.universe-slot')];
    assert.equal(slots.length, 4);
    const frame = () => new Promise(resolve => s.w.requestAnimationFrame(resolve));
    const move = (slot, pointerType) => slot.dispatchEvent(new s.w.PointerEvent('pointermove', {
      pointerType, clientX: 250, clientY: 150
    }));
    for (const slot of slots) {
      slot.getBoundingClientRect = () => ({left: 100, top: 50, width: 200, height: 400});
      move(slot, 'touch');
      await frame();
      assert.equal(s.d.querySelector('.is-tilting'), null);
      move(slot, 'mouse');
      await frame();
      assert.deepEqual([...s.d.querySelectorAll('.is-tilting')], [slot]);
      assert.equal(slot.style.getPropertyValue('--tilt-x'), '0.75');
      assert.equal(slot.style.getPropertyValue('--tilt-y'), '0.25');
      move(slot, 'mouse');
      slot.dispatchEvent(new s.w.PointerEvent('pointerleave', {pointerType: 'mouse'}));
      await frame();
      assert.equal(s.d.querySelector('.is-tilting'), null);
    }
    assert.deepEqual(s.errors, []);
  } finally { s.close(); }
});

test('Mes DCG tilts only the hovered community and keeps the selected booster route', async () => {
  for (const [id, code, target] of [[ids.a, codes.a, '.portal-space-avatar img'], [ids.b, codes.b, '[data-portal-stock="booster"]']]) {
    const s = page();
    try {
      const {d, w} = s;
      await until(() => d.querySelectorAll('.portal-space .dcg-xp').length === 2);
      const frame = () => new Promise(resolve => w.requestAnimationFrame(resolve));
      const links = [...d.querySelectorAll('a.portal-space[data-dcg]')];
      const selected = links.find(link => link.dataset.dcg === id);
      const other = links.find(link => link !== selected);
      const hover = async child => {
        child.dispatchEvent(new w.PointerEvent('pointermove', {
          pointerType: 'mouse', bubbles: true, clientX: 200, clientY: 165
        }));
        await frame();
      };
      for (const link of links) {
        link.getBoundingClientRect = () => ({left: 100, top: 15, width: 400, height: 200});
      }
      await hover(other.querySelector('.portal-space-copy h3'));
      assert.ok(other.classList.contains('is-tilting'));
      const child = selected.querySelector('.portal-space-face ' + target);
      await hover(child);
      assert.deepEqual([...d.querySelectorAll('.is-tilting')], [selected]);
      assert.equal(selected.style.getPropertyValue('--tilt-x'), '0.25');
      assert.equal(selected.style.getPropertyValue('--tilt-y'), '0.75');
      child.click();
      await until(() => s.navigations.length===1);
      const {url,method,target:where,body}=s.navigations[0];
      assert.equal(method,'post');
      assert.equal(where,'_self');
      assert.equal(url.origin,'https://tcg.yekelle-boulet.workers.dev');
      assert.equal(url.pathname,'/api/dcg/session');
      assert.equal(url.search,'');
      assert.equal(url.hash,'');
      assert.equal(body.code,code);
      assert.equal(body.tab,JSON.parse(w.sessionStorage.getItem('dcg:game-tab')).tab);
      assert.deepEqual(Object.keys(body).sort(),['access','code','dcg','tab']);
      assert.equal(body.dcg,id);
      assert.equal(body.access,(await s.raw.auth.getSession()).data.session.access_token);
      assert.doesNotMatch(JSON.stringify([url,w.history.state,w.sessionStorage,d.body.innerHTML]),/FICTION|NEVER_TRANSFER_THIS/);
      assert.equal(s.frames.length,0);
      assert.equal(s.windows.length, 0);
      assert.deepEqual(s.errors, []);
    } finally { s.close(); }
  }
});

test('a DCG entry skips home artwork until the router has taken over', async () => {
  for (const hash of ['#tcg', '#tcg/mon-compte', '#accueil', '#tcg-autre']) {
    const s = page({hash, user: null});
    try {
      const {documentElement: root} = s.d;
      assert.equal(root.hasAttribute('data-dcg-entry'), hash === '#tcg' || hash.startsWith('#tcg/'));
      await tick();
      assert.equal(root.hasAttribute('data-dcg-entry'), false);
      assert.equal(s.d.getElementById('page-accueil').hidden, hash === '#tcg' || hash.startsWith('#tcg/'));
      await s.go('#accueil');
      assert.equal(s.d.querySelector('[data-community-banner="accueil"]').hidden, false);
    } finally { s.close(); }
  }
});

test('Phasmophobia waits for its first visit and keeps late galleries off the DCG', async () => {
  const s = page({hash: '#tcg', user: null});
  try {
    const {w, d} = s, requests = [];
    let release;
    const slow = new Promise(resolve => { release = resolve; });
    const article = {slug:'test', title:'Actualité test', excerpt:'', blocks:[], publishedAt:'2026-01-01'};
    const short = {id:'123456789ab', title:'Test', thumbnail:'https://i.ytimg.com/vi/123456789ab/hqdefault.jpg'};
    w.fetch = async url => {
      const {pathname} = new URL(url, w.location);
      if (pathname === '/api/latest-youtube') return {ok:false};
      requests.push(pathname);
      await slow;
      const payload = String(url).includes('shorts') ? {schemaVersion:1, videos:[short]}
        : String(url).includes('phasmo_news_articles') ? [article] : {schemaVersion:1, articles:[]};
      return {ok:true, json:async () => payload};
    };
    for (const file of ['module','news']) w.eval(read('public/modules/phasmophobia/'+file+'.js'));
    await s.go('#tcg/mon-compte');
    await s.go('#accueil');
    assert.deepEqual(requests, []);
    await s.go('#phasmophobia/news/test');
    assert.deepEqual(requests.sort(), ['/data/phasmo-news.json','/data/phasmo-shorts.json','/rest/v1/phasmo_news_articles']);
    await s.go('#tcg');
    release();
    await tick();
    assert.equal(d.querySelector('.phasma-short-thumb, .phasma-news-track'), null);
    await s.go('#phasmophobia/news/test');
    await until(() => d.querySelector('.phasma-news-reader-title'));
    assert.equal(d.querySelector('.phasma-news-reader-title').textContent, article.title);
    await s.go('#phasmophobia');
    assert.equal(d.querySelectorAll('.phasma-short-thumb').length, 1);
    assert.equal(d.querySelectorAll('.phasma-news-track').length, 1);
    assert.equal(requests.length, 3);
    assert.deepEqual(s.errors, []);
  } finally { s.close(); }
});

test('late Phasmophobia news cards follow the mouse while their carousel scrolls', async () => {
  const s = page({hash: '#phasmophobia'});
  try {
    const {w, d} = s;
    const items = Array.from({length: 10}, (_, i) => ({
      slug: 'news-' + i, title: 'News ' + i, excerpt: '', blocks: [], publishedAt: '2026-01-01'
    }));
    w.fetch = async () => ({ok: true, json: async () => items});
    w.eval(read('public/modules/phasmophobia/news.js'));
    await until(() => d.querySelector('.phasma-news-track'));
    const track = d.querySelector('.phasma-news-track');
    track.closest('details').open = true;
    const cards = track.querySelectorAll('a.phasma-news-card');
    assert.equal(cards.length, 10);
    assert.equal(cards[0].hash, '#phasmophobia/news/news-0');
    assert.equal(cards[9].hostname, 'www.kineticgames.co.uk');
    const frame = () => new Promise(resolve => w.requestAnimationFrame(resolve));
    const point = child => child.dispatchEvent(new w.PointerEvent('pointerover', {
      pointerType: 'mouse', bubbles: true, clientX: 150, clientY: 200
    }));
    let left = 100;
    cards[0].getBoundingClientRect = () => ({left, top: 50, width: 200, height: 300});
    point(cards[0].querySelector('.phasma-news-card-title'));
    await frame();
    assert.equal(cards[0].style.getPropertyValue('--tilt-x'), '0.25');
    left = 50;
    track.dispatchEvent(new w.Event('scroll'));
    await frame();
    assert.equal(cards[0].style.getPropertyValue('--tilt-x'), '0.5');
    cards[9].getBoundingClientRect = cards[0].getBoundingClientRect;
    point(cards[9].querySelector('img'));
    await frame();
    assert.deepEqual([...track.querySelectorAll('.is-tilting')], [cards[9]]);
    await s.go('#phasmophobia/news');
    assert.equal(d.querySelector('.is-tilting'), null);
    const archive = d.querySelector('.phasma-news-archive-grid .phasma-news-card');
    assert.equal(archive.hash, '#phasmophobia/news/news-9');
    archive.getBoundingClientRect = cards[0].getBoundingClientRect;
    point(archive);
    await frame();
    assert.equal(d.querySelector('.is-tilting'), null);
    assert.deepEqual(s.errors, []);
  } finally { s.close(); }
});

test('footer and floating social links announce and isolate the new tab', () => {
 const s = page({hash: '#phasmophobia'});
 try {
  const names = {twitch: 'Twitch', youtube: 'YouTube', tiktok: 'TikTok', discord: 'Discord'};
  for (const selector of ['.site-footer .socials', '.floating-socials']) {
   const links = s.d.querySelectorAll(selector + ' a');
   assert.deepEqual([...links].map(link => link.dataset.link).sort(), Object.keys(names).sort());
   for (const link of links) {
    assert.equal(link.target, '_blank');
    assert.ok(link.relList.contains('noopener'));
    assert.ok(link.relList.contains('noreferrer'));
    assert.equal(link.getAttribute('aria-label'), names[link.dataset.link] + ' (nouvel onglet)');
   }
  }
 } finally { s.close(); }
});

const paypalReturnKey = 'deadelustv:paypal:return:v1';
const paypalApproval = 'https://www.paypal.com/webapps/billing/subscriptions?ba_token=BA-FICTITIOUS';

function supportPage({blocked = false} = {}) {
 const s = page({hash: '#phasmophobia', search: '?scope=fictitious'});
 const opens = [], actions = [], posts = [];
 const open = s.w.open;
 s.w.open = (url, target, ...options) => {
  opens.push([url, target, ...options]);
  if (blocked) return null;
  const tab = open(url, target);
  const events = new s.w.EventTarget();
  tab.addEventListener = events.addEventListener.bind(events);
  tab.leave = () => { tab.close(); events.dispatchEvent(new s.w.Event('pagehide')); };
  tab.opener = s.w;
  tab.document = s.d.implementation.createHTMLDocument();
  tab.sessionStorage.getItem = key => tab.sessionStorage.get(key) ?? null;
  return tab;
 };
 s.w.HTMLFormElement.prototype.submit = function () {
  posts.push({document: this.ownerDocument, method: this.method, action: this.action,
   fields: Array.from(this.elements, field => [field.name, field.value])});
 };
 s.w.fetch = async (url, options) => {
  const {action} = JSON.parse(options.body);
  actions.push(action);
  if (url !== 'https://tcg.yekelle-boulet.workers.dev/api/paypal/subscription' ||
      options.method !== 'POST' || !options.headers.Authorization?.startsWith('Bearer ')) {
   throw Error('Unexpected subscription request');
  }
  const state = {ownerId: s.actor, checkoutMode: 'monthly', subscriptionAmount: '1.00', items: []};
  if (action === 'state') return {status: 200, json: async () => state};
  if (action !== 'start') throw Error('Unexpected subscription action');
  const intentId = ids.ownerA;
  state.items.push({kind: 'subscription', intentId, state: 'pending', providerState: 'APPROVAL_PENDING'});
  return {status: 200, json: async () => ({state, creation: {intentId, approvalUrl: paypalApproval}})};
 };
 s.w.eval(read('public/assets/paypal-navigation.js'));
 s.w.eval(read('public/assets/paypal-support.js'));
 const dialog = s.d.getElementById('paypal-support-dialog');
 return {...s, opens, actions, posts, dialog, confirm: dialog.querySelector('[data-paypal-support-confirm]')};
}

for (const selector of ['.footer-support', '.floating-support']) {
 test(selector + ' reserves a separate PayPal tab only on confirmation', async () => {
  const s = supportPage();
  try {
   const initial = s.w.location.href;
   s.d.querySelector(selector).click();
   assert.ok(s.dialog.open);
   assert.equal(s.opens.length, 0);
   s.confirm.click();
   // Popup permission belongs to this click and may be gone after the first await.
   assert.deepEqual(s.opens, [['about:blank', '_blank']]);
   const tab = s.windows[0];
   assert.equal(tab.opener, null);
   assert.equal(tab.location.href, 'about:blank');
   assert.ok(tab.document.title.trim());
   assert.match(tab.document.documentElement.lang, /^fr\b/);
   assert.ok(tab.document.body.textContent.trim());
   assert.ok(tab.document.body.style.length);
   await until(() => s.posts.length);
   assert.deepEqual(s.actions, ['state', 'start']);
   assert.equal(s.opens.length, 1);
   assert.equal(tab.closed, false);
   assert.equal(s.posts.length, 1);
   const {document, method, action, fields} = s.posts[0];
   assert.equal(document, tab.document);
   assert.equal(method, 'post');
   assert.equal(action, 'https://tcg.yekelle-boulet.workers.dev/api/paypal/checkout');
   assert.deepEqual(fields, [['approval', paypalApproval]]);
   const saved = JSON.parse(tab.sessionStorage.getItem(paypalReturnKey));
   assert.equal(saved.page, '/#phasmophobia');
   assert.ok(saved.expiresAt > Date.now());
   assert.equal(s.w.sessionStorage.getItem(paypalReturnKey), null);
   assert.equal(s.w.location.href, initial);
  } finally { s.close(); }
 });
}

for (const coarse of [false, true]) {
 test('PayPal uses a centered desktop popup or a normal tab on touch screens (coarse=' + coarse + ')', async () => {
  const s = supportPage();
  try {
   Object.defineProperty(s.w, 'screen', {value: {availWidth: 1600, availHeight: 900, availLeft: 0, availTop: 0}});
   Object.assign(s.w, {outerWidth: 1200, outerHeight: 800, screenX: 100, screenY: 40});
   s.w.matchMedia = query => ({matches: coarse && query.includes('pointer: coarse')});
   const status = s.dialog.querySelector('[data-paypal-support-status]');
   s.d.querySelector('.floating-support').click();
   assert.equal(s.opens.length, 0);
   assert.ok(!status.hasAttribute('data-verifying'));
   assert.equal(s.confirm.getAttribute('aria-label'), coarse ? 'Soutenir (nouvel onglet)' : 'Soutenir (nouvelle fenêtre)');
   s.confirm.click();
   s.confirm.click();
   const features = 'popup=yes,resizable=yes,scrollbars=yes,width=500,height=700,left=450,top=90';
   assert.deepEqual(s.opens, [coarse ? ['about:blank', '_blank'] : ['about:blank', '_blank', features]]);
   assert.ok(status.hasAttribute('data-verifying'));
   assert.match(status.textContent, /Vérification.*environ 5 secondes entre deux contrôles/);
   const child = s.windows[0];
   assert.equal(child.opener, null);
   assert.equal(child.document.querySelector('[role="status"]').textContent, status.textContent);
   await until(() => s.posts.length);
   assert.deepEqual(s.actions, ['state', 'start']);
   assert.equal(s.posts.length, 1);
   assert.equal(s.posts[0].document, child.document);
   assert.equal(JSON.parse(child.sessionStorage.getItem(paypalReturnKey)).closeOnCancel, coarse ? undefined : true);
   assert.equal(s.dialog.open, false);
   assert.ok(!status.hasAttribute('data-verifying'));
  } finally { s.close(); }
 });
}

test('PayPal cancellation closes the desktop popup and preserves the opening page', async () => {
 const s = supportPage();
 try {
  const openingPage = s.w.location.href;
  Object.defineProperty(s.w, 'screen', {value: {availWidth: 1600, availHeight: 900}});
  s.w.matchMedia = () => ({matches: false});
  s.d.querySelector('.footer-support').click();
  s.confirm.click();
  await until(() => s.posts.length);
  assert.deepEqual(s.posts[0].fields, [['approval', paypalApproval], ['popup_return', '1']]);
  const popup = s.windows[0];
  const storage = popup.sessionStorage;
  storage.removeItem = key => storage.delete(key);
  const replacements = [];
  const origin = s.w.location.origin;
  const callback = {
   sessionStorage: storage, close: () => popup.close(), get closed() { return popup.closed; },
   location: {origin, href: origin + '/?soutien=annule', replace: url => replacements.push(url)}
  };
  callback.top = callback;
  require('node:vm').runInNewContext(read('public/assets/paypal-navigation.js'), {window: callback, URL, URLSearchParams});
  assert.equal(popup.closed, true);
  assert.deepEqual(replacements, []);
  assert.equal(storage.getItem(paypalReturnKey), null);
  assert.equal(s.w.sessionStorage.getItem(paypalReturnKey), null);
  assert.equal(s.w.location.href, openingPage);
 } finally { s.close(); }
});

test('PayPal popup returns only an opaque signal and the portal waits for server confirmation', async () => {
 const s = supportPage();
 try {
  const openingPage = s.w.location.href;
  Object.defineProperty(s.w, 'screen', {value: {availWidth: 1600, availHeight: 900}});
  s.w.matchMedia = () => ({matches: false});
  const refreshed = [];
  s.w.TCGSupport = {refresh: () => refreshed.push('appearance')};
  s.w.DCGDailyPass = {refresh: () => refreshed.push('pass')};
  s.d.querySelector('.floating-support').click();
  s.confirm.click();
  await until(() => s.posts.length);
  const popup = s.windows[0];
  const storage = popup.sessionStorage;
  storage.removeItem = key => storage.delete(key);
  const {popupId} = JSON.parse(storage.getItem(paypalReturnKey));
  assert.ok(popupId && popupId !== ids.ownerA);
  const events = [];
  const signal = (key, newValue) => s.w.dispatchEvent(new s.w.StorageEvent('storage', {key, newValue}));
  const origin = s.w.location.origin;
  const callback = {
   sessionStorage: storage, close: () => popup.close(), get closed() { return popup.closed; },
   localStorage: {setItem(key, value) { events.push([key, value]); signal(key, value); }, removeItem(key) { signal(key, null); }},
   location: {origin, href: origin + '/?soutien=retour'}
  };
  callback.top = callback;
  const requests = [];
  let confirm;
  s.w.fetch = (_, options) => {
   requests.push(JSON.parse(options.body));
   return new Promise(resolve => { confirm = resolve; });
  };
  const key = s.w.DEADELUSTV_PAYPAL_NAVIGATION.popupKey;
  signal(key, ids.onlyA);
  await tick();
  assert.equal(requests.length, 0);
  require('node:vm').runInNewContext(read('public/assets/paypal-navigation.js'), {window: callback, URL, URLSearchParams});
  assert.equal(popup.closed, true);
  assert.deepEqual(events, [[key, popupId]]);
  signal(key, popupId);
  await until(() => confirm);
  assert.deepEqual(requests, [{action: 'state', afterApproval: true}]);
  assert.deepEqual(refreshed, []);
  const notice = s.d.getElementById('paypal-return-status');
  assert.match(notice.textContent, /Vérification/);
  const item = {kind: 'subscription', intentId: ids.ownerA, state: 'active', providerState: 'ACTIVE'};
  confirm({status: 200, json: async () => ({ownerId: s.actor, checkoutMode: 'monthly', subscriptionAmount: '1.00',
   items: [item], support: {eligible: true, benefits_enabled: true}})});
  await until(() => refreshed.length);
  assert.deepEqual(refreshed, ['appearance', 'pass']);
  assert.match(notice.textContent, /abonnement PayPal est actif/);
  assert.equal(s.w.location.href, openingPage);
  assert.deepEqual(s.actions, ['state', 'start']);
 } finally { s.close(); }
});

test('PayPal resumes the current request even if older history disappears between visits', async () => {
 const s = supportPage();
 try {
  const storage = s.w.sessionStorage;
  const prefix = 'tcg:paypal:monthly:' + s.actor + ':';
  storage.setItem(prefix + 'start:initial', ids.a);
  storage.setItem(prefix + 'restart:' + ids.ownerA, ids.b);
  const prior = {kind: 'subscription', intentId: ids.ownerA, state: 'superseded'};
  const current = {kind: 'subscription', intentId: ids.onlyA, state: 'unverified', providerState: null};
  const calls = [];
  s.w.fetch = async (_, options) => {
   const body = JSON.parse(options.body);
   calls.push(body);
   const items = calls.length <= 2 ? [current, prior] : [current];
   const state = {ownerId: s.actor, checkoutMode: 'monthly', subscriptionAmount: '1.00', items};
   if (body.action === 'state') return {status: 200, json: async () => state};
   if ([ids.a, ids.b].includes(body.requestId)) return {status: 409};
   return {status: 200, json: async () => ({state, creation: {intentId: current.intentId, approvalUrl: paypalApproval}})};
  };
  for (const selector of ['.footer-support', '.floating-support']) {
   s.d.querySelector(selector).click();
   s.confirm.click();
   await until(() => !s.dialog.open || s.windows.at(-1)?.closed);
   assert.equal(s.windows.at(-1).closed, false);
   assert.deepEqual(s.posts.at(-1).fields, [['approval', paypalApproval]]);
  }
  assert.deepEqual(calls.map(body => body.action), ['state', 'start', 'state', 'start']);
  const requestId = storage.getItem(prefix + 'resume:' + current.intentId);
  assert.ok(requestId);
  assert.deepEqual(calls[1], {action: 'start', kind: 'subscription', amount: '1.00', requestId});
  assert.deepEqual(calls[3], calls[1]);
  assert.equal(storage.getItem(prefix + 'restart:' + ids.ownerA), ids.b);
 } finally { s.close(); }
});

test('PayPal stops on a real conflict instead of requesting a second checkout', async () => {
 const s = supportPage();
 try {
  const read = s.w.fetch;
  s.w.fetch = (url, options) => {
   if (JSON.parse(options.body).action === 'state') return read(url, options);
   s.actions.push('start');
   return {status: 409};
  };
  s.d.querySelector('.footer-support').click();
  s.confirm.click();
  await until(() => s.windows[0]?.closed);
  assert.deepEqual(s.actions, ['state', 'start']);
  assert.equal(s.posts.length, 0);
  assert.match(s.dialog.textContent, /état de ta demande a changé/);
 } finally { s.close(); }
});

test('only a returning owner with a prior checkout in this tab prepares PayPal before opening the dialog', async () => {
 const s = supportPage();
 try {
  const change = () => s.d.dispatchEvent(new s.w.Event('visibilitychange'));
  const storage = s.w.sessionStorage;
  const prefix = 'tcg:paypal:monthly:';
  storage.setItem(prefix + ids.onlyA + ':start:initial', ids.a);
  storage.setItem(prefix + s.actor + ':cancel:' + ids.b, ids.a);
  change();
  await tick();
  assert.equal(s.actions.length, 0);
  storage.setItem(prefix + s.actor + ':start:initial', ids.b);
  change();
  change();
  await until(() => s.actions.length > 0);
  await tick();
  change();
  await tick();
  assert.deepEqual(s.actions, ['state']);
  assert.equal(s.dialog.open, false);
  assert.equal(s.opens.length, 0);
  assert.equal(s.posts.length, 0);
 } finally { s.close(); }
});

test('the dialog shares a returning account read in flight and still requires confirmation', async () => {
 const s = supportPage();
 try {
  s.w.sessionStorage.setItem('tcg:paypal:monthly:' + s.actor + ':restart:' + ids.a, ids.b);
  s.d.dispatchEvent(new s.w.Event('visibilitychange'));
  s.d.querySelector('.footer-support').click();
  await tick();
  assert.deepEqual(s.actions, ['state']);
  assert.equal(s.opens.length, 0);
  s.confirm.click();
  await until(() => s.posts.length);
  assert.deepEqual(s.actions, ['state', 'start']);
  assert.equal(s.opens.length, 1);
 } finally { s.close(); }
});

test('the payment tab shows the server retry delay and stops waiting when cancelled', async () => {
 const s = supportPage();
 const respond = s.w.fetch;
 let timer;
 const originalInterval = s.w.setInterval;
 s.w.setInterval = (fn, delay) => (timer = originalInterval(fn, delay));
 const clear = s.w.clearInterval;
 s.w.clearInterval = id => { clear(id); if (id === timer) timer = null; };
 s.w.fetch = (url, options) => JSON.parse(options.body).action === 'state' ? respond(url, options)
  : Promise.resolve({status: 202, json: async () => ({checkout: 'verifying', retryAfterMs: 13500})});
 try {
  s.d.querySelector('.footer-support').click();
  s.confirm.click();
  const tab = s.windows[0];
  await until(() => tab.document.body.textContent.includes('14 s.'));
  const status = s.dialog.querySelector('[data-paypal-support-status]');
  assert.equal(tab.document.querySelector('[role="status"]').textContent, status.textContent);
  assert.match(status.textContent, /Vérification de ta demande.*un peu plus de temps/);
  assert.doesNotMatch(status.textContent, /5 secondes/);
  assert.ok(status.hasAttribute('data-verifying'));
  assert.ok(timer);
  s.dialog.querySelector('[data-paypal-support-close]').click();
  assert.equal(tab.closed, true);
  assert.ok(!status.hasAttribute('data-verifying'));
  assert.equal(timer, null);
  assert.equal(s.posts.length, 0);
 } finally { s.close(); }
});

test('closing the child window during verification enables another attempt immediately', async () => {
 const s = supportPage();
 const respond = s.w.fetch;
 let signal;
 s.w.fetch = (url, opts) => {
  if (JSON.parse(opts.body).action === 'state') return respond(url, opts);
  signal = opts.signal;
  return Promise.resolve({status: 202, json: async () => ({checkout: 'verifying', retryAfterMs: 5000})});
 };
 try {
  s.d.querySelector('.footer-support').click();
  s.confirm.click();
  await until(() => s.windows[0].document.body.textContent.includes('5 s.'));
  assert.match(s.windows[0].document.querySelector('[role="status"]').textContent, /environ 5 secondes/);
  s.windows[0].leave();
  assert.ok(signal.aborted);
  assert.ok(!s.confirm.disabled);
  const status = s.dialog.querySelector('[data-paypal-support-status]');
  assert.ok(!status.hasAttribute('data-verifying'));
  assert.match(status.textContent, /fermée/);
  s.w.fetch = respond;
  s.confirm.click();
  await until(() => s.posts.length);
  assert.equal(s.windows.length, 2);
  assert.equal(s.posts.length, 1);
  assert.equal(s.posts[0].document, s.windows[1].document);
 } finally { s.close(); }
});

test('a blocked PayPal tab leaves the portal available for retry without starting checkout', async () => {
 const s = supportPage({blocked: true});
 try {
  const initial = s.w.location.href;
  s.d.querySelector('.footer-support').click();
  s.confirm.click();
  await tick();
  assert.deepEqual(s.opens, [['about:blank', '_blank']]);
  assert.ok(s.dialog.open);
  assert.equal(s.confirm.disabled, false);
  const status = s.dialog.querySelector('[data-paypal-support-status]');
  assert.match(status.textContent, /Autorise/);
  assert.ok(!status.hasAttribute('data-verifying'));
  assert.ok(!s.actions.includes('start'));
  assert.equal(s.posts.length, 0);
  assert.equal(s.w.location.href, initial);
 } finally { s.close(); }
});

test('cancelling support while the account loads closes the reserved tab', async () => {
 const s = supportPage();
 try {
  s.d.querySelector('.floating-support').click();
  s.confirm.click();
  s.dialog.querySelector('[data-paypal-support-close]').click();
  await tick();
  assert.equal(s.dialog.open, false);
  assert.equal(s.windows.length, 1);
  assert.equal(s.windows[0].closed, true);
  assert.ok(!s.actions.includes('start'));
  assert.equal(s.posts.length, 0);
 } finally { s.close(); }
});

test('rules display the rewritten FAQ and open the existing support and search dialogs', () => {
 const s = page({hash: '#tcg/regles', user: null});
 try {
  s.w.eval(read('public/assets/paypal-navigation.js'));
  s.w.eval(read('public/assets/paypal-support.js'));
  const faq = s.d.querySelector('.portal-faq');
  assert.equal(faq.querySelector('h2').textContent, 'Comment ça marche ?');
  assert.deepEqual([...faq.querySelectorAll('summary')].map(node => node.textContent), [
   'Comment jouer ?', 'Le Connexion Pass', 'Les boosters automatiques',
   'Les boosters de présence Twitch', 'Les drops manuels', 'Les Alkahests',
   'Les collections communes', 'Bonus et soutien'
  ]);
  assert.equal(s.d.querySelectorAll('.portal-rules-card').length, 5);
  const [game,pass,automatic,presence,drops,alkahests,collections,support]=[...faq.querySelectorAll('details')].map(d=>d.textContent);
  assert.match(game,/facultative/);
  assert.equal(faq.querySelector('small').textContent,'Bientôt, les collections uniques, les combats et bien d’autres nouveautés.');
  assert.match(pass,/commun à tous tes DCG éligibles/);
  assert.match(pass,/2 h, heure de Paris/);
  assert.match(pass,/accueil du portail DCG.*losange du jour/);
  assert.match(pass,/fin du cycle.*automatiquement.*réservées/);
  assert.doesNotMatch(pass,/Mon compte/);
  assert.match(pass,/du jour 1 au jour 10/);
  assert.match(pass,/1 € par mois/);
  assert.match(pass,/pas besoin de rejoindre le DCG de DeadelusTV/);
  assert.match(pass,/×2/);
  assert.match(automatic,/réserve.*pleine/);
  assert.match(presence,/présence.*chat Twitch/);
  assert.match(presence,/chaque DCG, les admins règlent.*plafond de gains par joueur/);
  assert.match(presence,/même plafond.*par jour et par live.*l’une des deux limites/);
  assert.match(presence,/compteur du jour.*2 h, heure de Paris.*live suivant/);
  assert.match(presence,/autant de boosters de live que tu veux.*ouvrir ne change pas tes compteurs/);
  assert.doesNotMatch(presence,/réserve.*pleine|(?:5|cinq) boosters/i);
  assert.match(drops,/réglages du DCG/);
  assert.match(drops,/même plafond de distributions par jour et par live/);
  assert.match(drops,/2 h, heure de Paris.*live continue.*garde son propre compteur/);
  assert.match(drops,/relance un live.*drops déjà distribués comptent toujours/);
  assert.match(drops,/Seul.*abonnement.*chaîne.*drop/);
  assert.match(drops,/PayPal ne double pas les drops/);
  assert.match(alkahests,/monnaie du jeu/);
  assert.match(alkahests,/détruit définitivement/);
  assert.match(alkahests,/Chaque DCG possède son propre portefeuille/);
  assert.match(collections,/rareté « Commun »/);
  assert.match(collections,/légendaire/);
  assert.match(collections,/150 Alkahests.*80.*100 Alkahests/);
  assert.match(collections,/même rareté/);
  assert.match(collections,/revendues, mises aux enchères, fusionnées ou améliorées/);
  assert.doesNotMatch(faq.textContent,/trois par live|À venir.*drops manuels|octroie un double drop/);
  assert.match(support,/J’ai pris la décision de faire ce DCG/);
  assert.match(support,/Si tu es abonné à la chaîne Twitch de DeadelusTV, tu bénéficies déjà de tous les avantages du soutien PayPal/);
  assert.match(support,/bonus Sub sur les drops de sa chaîne, selon les réglages de son DCG/);
  assert.match(support,/Ce double soutien est toujours apprécié, mais il n’accorde aucun bonus supplémentaire/);
  assert.match(support,/Le bonus du Connexion Pass reste plafonné à ×2 et le soutien PayPal ne double pas les drops/);
  assert.match(support,/Visibilité de mon soutien/);
  assert.match(support,/Résilier l’abonnement/);
  assert.doesNotMatch(support,/\bvous\b|MA chaîne Twitch/);

  const twitch = faq.querySelector('a[href="https://www.twitch.tv/deadelustv"]');
  assert.equal(twitch.textContent, 'DeadelusTV');
  assert.equal(twitch.target, '_blank');
  assert.ok(twitch.relList.contains('noopener'));

  const paypal = faq.querySelector('button[data-paypal-support-open]');
  const supportDialog = s.d.getElementById(paypal.getAttribute('aria-controls'));
  assert.equal(paypal.textContent, 'PayPal');
  assert.equal(supportDialog.id, 'paypal-support-dialog');
  paypal.click();
  assert.equal(supportDialog.open, true);
  assert.equal(s.signed, 0);
  supportDialog.querySelector('[data-paypal-support-close]').click();
  assert.equal(supportDialog.open, false);

  const search = faq.querySelector('button[data-portal-rules-search]');
  const searchDialog = s.d.querySelector('[data-portal-search-dialog]');
  assert.equal(search.textContent, 'ta propre carte');
  search.click();
  assert.equal(searchDialog.open, true);
  assert.equal(s.d.activeElement, searchDialog.querySelector('[data-portal-search]'));
  assert.equal(s.w.location.hash, '#tcg/regles');
 } finally { s.close(); }
});
test('FAQ links open the home Pass and common collections in the same tab without joining or buying',async()=>{
 for(const user of [null,ids.shared]){
  for(const [label,hash,selector] of [
   ['Connexion Pass','#tcg','#daily-pass-root'],
   ['Collections communes','#tcg/collections-communes','[data-common-root] .portal-heading']
  ]){
   const s=page({hash:'#tcg/regles',user});
   try{
    await until(()=>s.d.querySelector('.portal-faq [data-common-link]:not([hidden])'));
    const link=[...s.d.querySelectorAll('.portal-faq details a')].find(a=>a.textContent===label);
    assert.ok(link,label);
    assert.equal(link.getAttribute('href'),hash);
    assert.equal(link.target,'');
    link.closest('details').open=true;
    link.click();
    await until(()=>s.w.location.hash===hash&&s.d.querySelector(selector));
    if(label==='Connexion Pass')assert.equal(s.passes.at(-1).opts.view,'progress');
    assert.equal(s.signed+s.frames.length+s.navigations.length,0);
    assert.ok(!s.calls.some(c=>['join','purchase'].includes(c.args?.p_action)||c.name.includes('join')));
   }finally{s.close();}
  }
 }
});
test('the rules login status follows Twitch authentication without rebuilding the card', async () => {
 const s = page({hash: '#tcg/regles', user: null});
 try {
  const button = s.d.querySelector('.portal-rules-card[data-portal-login]');
  const status = button.querySelector('#dcg-rules-login-status');
  const faq = s.d.querySelector('.portal-faq details');
  assert.equal(status.textContent, 'Non connecté');
  assert.equal(status.hasAttribute('data-connected'), false);
  assert.deepEqual(button.getAttribute('aria-labelledby').split(' '),['dcg-rules-login-title','dcg-rules-login-description',status.id]);
  button.click();
  assert.equal(s.signed, 1);
  faq.open = true;
  await s.auth(ids.shared);
  assert.equal(status.textContent, 'Connecté');
  assert.equal(status.hasAttribute('data-connected'), true);
  assert.equal(s.d.querySelector('.portal-faq details'), faq);
  assert.equal(faq.open, true);
  await s.go('#tcg/mon-compte');
  await s.go('#tcg/regles');
  assert.equal(s.d.querySelector('#dcg-rules-login-status').textContent, 'Connecté');
  await s.auth(null);
  assert.equal(s.d.querySelector('#dcg-rules-login-status').textContent, 'Non connecté');
 } finally { s.close(); }
});

test('the rules login status waits for a saved Twitch session to be checked', async () => {
 const s = page({hash: '#phasmophobia', user: null});
 let finishRefresh;
 try {
  s.w.localStorage.setItem('sb-supabase-auth-token', 'SESSION_HINT');
  s.w.DEADELUSTV_AUTH = {
   ...s.w.DEADELUSTV_AUTH,
   refresh: () => new Promise(resolve => { finishRefresh = resolve; })
  };
  s.w.DEADELUSTV_DCG.render('regles');
  const status = s.d.querySelector('#dcg-rules-login-status');
  assert.equal(status.textContent, '');
  const login = s.d.querySelector('.portal-rules-card[data-portal-login]');
  assert.equal(login.disabled,true);
  login.click();
  assert.equal(s.signed,0);
  assert.equal(typeof finishRefresh, 'function');
  finishRefresh();
  await tick();
  assert.equal(login.disabled,false);
  assert.equal(status.textContent, 'Non connecté');
 } finally { s.close(); }
});

test('Accueil · variantes du médaillon XP et du menu disponibles et plus légères',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const bytes=file=>fs.readFileSync(path.resolve(__dirname,'../public',file));
 const html=read('public/index.html'),xp=read('public/modules/dcg/dcg-xp.css');
 const icons=[...html.matchAll(/class="main-nav-icon" src="(assets\/nav-[^"]+)-menu\.webp"/g)];
 assert.equal(icons.length,4);
 for(const [,base] of icons){
  const icon=bytes(base+'-menu.webp');
  assert.equal(icon.toString('ascii',8,12),'WEBP');
  assert.ok(icon.length<bytes(base+'.webp').length);
 }
 const base='assets/xp/dcg-xp-nebula-v3';
 const source=bytes('modules/dcg/'+base+'.png');
 assert.ok(xp.includes(base+'.png'));
 for(const width of [170,340]){
  const file=base+'-'+width+'.webp',image=bytes('modules/dcg/'+file);
  assert.ok(xp.includes(file));
  assert.equal(image.toString('ascii',8,16),'WEBPVP8L');
  assert.ok(image.length<source.length);
 }
});

test('asset revisions, component mounting and scoped CSS are preserved',()=>{
 const html=read('public/index.html'),css=read('public/modules/dcg/portal.css');
 assert.ok(html.includes('src="assets/paypal-support.js?rev=paypal-reprise-5s-1"'));
  const expected={config:'supabase-vps-1','portal-entry':'images-05-1','portal-session':'constellation-fiches-1','portal-client':'reprise-08-1','dcg-xp':'accessibilite-05-4','dcg-xp-pass':'reprise-08-1','portal-stock':'reprise-08-1',profile:'accessibilite-05-4',common:'accessibilite-05-4','portal-live':'live-focus-1',portal:'admissions-05-1'};
 assert.ok(read('public/dcg-session.html').includes('src="modules/dcg/portal-session.js?rev='+expected['portal-session']+'"'));
 for(const [file,revision] of Object.entries(expected)){
  const scripts=[...html.matchAll(new RegExp(`src="modules/dcg/${file}\\.js([^"/]*)"`,'g'))];
  assert.deepEqual(scripts.map(match=>match[1]),['?rev='+revision],file);
 }
 assert.match(html,/modules\/dcg\/portal\.css\?rev=admissions-04-1/);
 assert.match(html,/modules\/dcg\/dcg-xp\.css\?rev=chargement-07-3/);
 assert.match(html,/modules\/dcg\/profile\.css\?rev=accessibilite-05-4/);
 assert.match(css,/\.portal-role-card\[hidden\]\{display:none;\}/);
 assert.match(css,/prefers-reduced-motion/);assert.match(css,/portal-ticker/);assert.match(css,/#page-tcg/);
});

test('a returning owner first sees Mon DCG after both the session and memberships are verified',async()=>{
 let resolveUser,resolveMemberships,membershipPending=false;
 const user=new Promise(resolve=>{resolveUser=resolve;});
 const memberships=new Promise(resolve=>{resolveMemberships=resolve;});
 const s=page({user:ids.ownerA,getUser:()=>user,rpc:async(name,args,normal)=>{
  if(args.p_action==='memberships'){membershipPending=true;await memberships;}
  return normal(name,args);
 }});
 try{
  const streamer=s.d.querySelector('[data-portal-streamer]');
  const viewer=s.d.querySelector('[data-portal-viewer]');
  assert.equal(streamer.hidden,true);
  assert.equal(viewer.hidden,true);
  streamer.click();viewer.click();
  assert.equal(s.signed,0);
  assert.equal(s.frames.length,0);
  resolveUser({data:{user:{id:ids.ownerA}},error:null});
  await until(()=>membershipPending);
  assert.equal(streamer.hidden,true);
  assert.equal(viewer.hidden,true);
  assert.equal(s.d.querySelector('[data-general-xp]').hidden,true);
  resolveMemberships();
  await until(()=>s.d.querySelector('a[data-portal-streamer]:not([hidden])'));
  const direct=s.d.querySelector('a[data-portal-streamer]');
  assert.equal(direct.textContent.trim(),'Mon DCG');
  assert.equal(direct.href,s.w.DCGSession.href(ids.a,'boosters',{dcgCode:codes.a}));
  assert.equal(viewer.hidden,true);
 }finally{s.close();}
});

test('only a confirmed absent session reveals both roles after a failed auth read',async()=>{
 for(const missing of [false,true]){
  const error={name:missing?'AuthSessionMissingError':'AuthRetryableFetchError'};
  const s=page({user:ids.ownerA,getUser:async()=>({data:{user:null},error})});
  try{
   const streamer=s.d.querySelector('[data-portal-streamer]');
   const viewer=s.d.querySelector('[data-portal-viewer]');
   await until(()=>s.d.querySelector(missing?'#dcg-annuaire [data-portal-login]':'[data-spaces-retry]'));
   assert.equal(streamer.hidden,!missing);
   assert.equal(viewer.hidden,!missing);
   if(!missing){assert.equal(s.d.querySelector('#dcg-annuaire [data-portal-login]'),null);continue;}
   assert.equal(s.d.querySelector('[data-general-xp] .dcg-xp__number').textContent,'0');
   assert.equal(s.d.querySelector('[data-xp-retry],[data-portal-my-retry]'),null);
   assert.equal(s.d.querySelector('#dcg-annuaire [data-portal-login]').textContent,'Se connecter avec Twitch');
   s.d.querySelector('#dcg-annuaire [data-portal-login]').click();
   assert.equal(s.signed,1);
  }finally{s.close();}
 }
});

test('Viewer is available signed out and login scrolls to the directory regardless of membership',async()=>{
 for(const empty of [false,true]){
  const s=page({user:null,rpc:(n,a,normal)=>empty&&a.p_action==='memberships'?{data:{actor_id:ids.shared,data:{items:[]}},error:null}:normal(n,a)});
  try{
   let scrolls=0;
   s.d.querySelector('#dcg-annuaire .portal-section-top').scrollIntoView=opts=>{assert.equal(opts.block,'center');scrolls++;};
   const viewer=s.d.querySelector('[data-portal-viewer]');
   assert.equal(s.signed,0);
   assert.equal(viewer.hidden,false);
   assert.equal(s.d.querySelector('[data-portal-streamer-label]').textContent,'Je suis Streamer');
   viewer.click();assert.equal(s.signed,1);assert.equal(scrolls,0);
   assert.equal(s.w.sessionStorage.getItem('dcg-streamer-entry-until'),null);
   await s.auth(ids.shared);await until(()=>scrolls===1);
   const dialog=s.d.querySelector('[data-portal-search-dialog]');
   assert.equal(dialog.open,false);
   assert.equal(s.w.sessionStorage.getItem('dcg-viewer-directory-until'),null);
   assert.equal(viewer.hidden,true);
   assert.equal(s.d.querySelectorAll('[data-dcg]').length,empty?0:2);
   const search=s.d.querySelector('[data-portal-search-open]');
   search.click();
   assert.equal(dialog.open,true);
   dialog.querySelector('[data-portal-search-close]').click();
   assert.equal(s.d.activeElement,search);
   await s.auth(ids.shared);
   assert.equal(dialog.open,false);
   assert.equal(scrolls,1);
   assert.equal(s.signed,1);
   await s.auth(null);assert.equal(viewer.hidden,false);
  }finally{s.close();}
 }
});

test('Viewer returns to the directory even if membership retrieval fails',async()=>{
 for(const rejected of [false,true]){
  const marker='dcg-viewer-directory-until';
  const s=page({user:ids.admin,sessionStorage:{[marker]:String(Date.now()+60_000)},rpc:(n,a,normal)=>
   rejected&&a.p_action==='memberships'?{data:null,error:{message:'Indisponible'}}:normal(n,a)});
  try{
   const dialog=s.d.querySelector('[data-portal-search-dialog]');
   let scrolls=0;
   s.d.querySelector('#dcg-annuaire .portal-section-top').scrollIntoView=()=>scrolls++;
   const list=s.d.querySelector('[data-portal-spaces]');
   await until(()=>rejected?list.querySelector('[data-spaces-retry]'):scrolls===1);
   assert.equal(scrolls,1);
   assert.equal(dialog.open,false);
   assert.equal(s.d.querySelector('[data-portal-viewer]').hidden,true);
   assert.equal(s.w.sessionStorage.getItem(marker),null);
   assert.equal(s.frames.length,0);
   if(rejected){
    assert.equal(list.querySelector('[data-spaces-retry]').textContent,'Réessayer');
    assert.doesNotMatch(s.d.querySelector('#dcg-annuaire').textContent,/Recharger mes DCG|Impossible de retrouver tes DCG/);
   }
  }finally{s.close();}
 }
});

// Le VPS refuse la lecture privée avant la première adhésion, même quand
// l'invitation est ouverte et que la session Twitch est valide.
const firstViewerError={code:'42501',message:'Compte de recette Viewer non admis'};
function firstViewerRpc(name,args,normal){
 if(name==='tcg_portal'&&args.p_action==='memberships')return {data:null,error:firstViewerError};
 return normal(name,args);
}

test('a first Viewer sees an empty directory of their own DCGs instead of a failed lookup',async()=>{
 const s=page({rpc:firstViewerRpc});
 try{
  await tick();
  assert.match(s.d.querySelector('[data-portal-spaces]').textContent,/aucun DCG à ton actif/);
  assert.ok(s.d.querySelector('[data-portal-search-open]'));
  assert.equal(s.signedRequests.length,0);
 }finally{s.close();}
});

test('a first Viewer can join from the directory or a legacy invitation only after accepting',async()=>{
 for(const [path,join] of [['chaine/11001','tcg_portal'],[ids.a+'/'+ids.ownerA,'tcg_dcg_join']]){
  const s=page({hash:'#tcg/rejoindre/'+path,rpc:(name,args,normal)=>{
   if(name==='tcg_dcg_invitation')return {data:rows[0],error:null};
   if(name==='tcg_dcg_route_codes')return {data:[],error:null};
   if(name==='tcg_portal'&&args.p_action==='join'){
    assert.equal(args.p_payload.dcg_id,ids.a);
    return {data:{actor_id:ids.shared,data:{actor_id:ids.shared,dcg_id:ids.a,membership:'active'}},error:null};
   }
   return firstViewerRpc(name,args,normal);
  }});
  try{
   await tick();
   const accept=s.d.querySelector('[data-portal-invitation-continue]');
   assert.equal(accept?.textContent,'Accepter',path);
   assert.equal(s.signedRequests.length,0);
   assert.equal(s.frames.length,0);
   accept.click();
   await until(()=>s.frames[0]?.location.href.includes('#/profil'));
   assert.deepEqual(s.signedRequests.map(call=>call.name),[join]);
  }finally{s.close();}
 }
});

test('the first Viewer exception never opens a private route or ignores other membership errors',async()=>{
 for(const [path,error] of [
  ['ouvrir/'+codes.a+'/boosters',firstViewerError],
  ['rejoindre/'+codes.a,{...firstViewerError,message:'Valid Auth session required'}],
  ['rejoindre/'+codes.a,{...firstViewerError,code:'P0001'}]
 ]){
  const s=page({hash:'#tcg/'+path,rpc:(name,args,normal)=>args.p_action==='memberships'?{data:null,error}:normal(name,args)});
  try{
   await tick();
   assert.match(s.d.querySelector('#dcg-portal-root h1').textContent,/indisponible/);
   assert.equal(s.d.querySelector('[data-portal-invitation-continue]'),null);
   assert.equal(s.signedRequests.length+s.frames.length+s.navigations.length,0);
  }finally{s.close();}
 }
});

test('the invitation displays static rules after Twitch login and opens the card editor with only a join request',async()=>{
 let completeJoin;
 const s=page({memberships:[],hash:'#tcg/rejoindre/K7m2P4',user:null,rpc:(name,args,normal)=>{
  if(name==='tcg_dcg_join_by_code')return new Promise(resolve=>{completeJoin=()=>resolve(normal(name,args));});
  if(name!=='tcg_dcg_invitation_by_code')return firstViewerRpc(name,args,normal);
  assert.equal(args.p_code,'k7m2p4');
  return {data:{dcg_id:ids.a,display_name:'Étoile & Boréal',registration_open:true,launched:false},error:null};
 }});
 try{
  await until(()=>s.d.querySelector('#dcg-portal-root [data-portal-login]'));
  assert.match(s.d.querySelector('#dcg-portal-root h1').textContent,/Étoile & Boréal/);
  assert.equal(s.d.querySelector('[data-portal-invitation-continue]'),null);
  const login=s.d.querySelector('#dcg-portal-root [data-portal-login]');
  assert.equal(login.textContent,'Connexion à Twitch');
  assert.ok(login.classList.contains('portal-invitation-action'));
  login.click();
  assert.equal(s.signed,1);
  await s.auth(ids.shared);
  const accept=s.d.querySelector('[data-portal-invitation-continue]');
  assert.equal(accept.textContent,'Accepter');
  assert.ok(accept.classList.contains('portal-invitation-action'));
  const displayed=s.d.querySelector('.portal-viewer-rule-text');
  assert.equal(displayed.previousElementSibling.textContent,'Règlement Viewer');
  assert.deepEqual([...displayed.querySelectorAll('ul > li > strong')].map(node=>node.textContent),[
   'Respecte les autres.','Garde les échanges amicaux.','Joue honnêtement.','Respecte la vie privée.',
   'En cas de problème, contacte la modération.'
  ]);
  assert.match(displayed.textContent,/signale-le en privé à l’équipe via le formulaire de contact/);
  assert.equal(s.signedRequests.length,0);
  accept.click();
  assert.equal(s.frames.length,0);
  await until(()=>completeJoin);
  assert.equal(s.frames.length,0);
  completeJoin();
  await until(()=>s.frames[0]?.location.href.startsWith('https://'));
  const url=new URL(s.frames[0].location.href), params=new URLSearchParams(url.hash.split('?')[1]);
  assert.equal(url.origin,'https://tcg.yekelle-boulet.workers.dev');
  assert.equal(url.search,'');
  assert.equal(url.hash.split('?')[0],'#/profil');
  assert.equal(params.get('carte'),'viewer');
  assert.equal(params.get('dcg'),null);
  assert.equal(params.get('chaine'),'k7m2p4');
  assert.match(params.get('portal_bridge'),/^[0-9a-f-]{36}$/);
  assert.equal(params.get('invitation'),null);
  assert.doesNotMatch(url.href,/access_token|refresh_token|FICTION|NEVER_/);
  assert.deepEqual(s.signedRequests.map(({name})=>name),['tcg_dcg_join_by_code']);
  assert.match(s.signedRequests[0].authorization,/^Bearer .*\.FICTION$/);
  assert.ok(!s.calls.some(({name})=>name==='tcg_rule_state'||name==='tcg_accept_rule'));
 }finally{s.close();}
});

test('an owner opens their boosters from the invitation even when Viewer registration is closed', async () => {
 for (const registrationOpen of [true, false]) {
  const s = page({hash: '#tcg/rejoindre/' + codes.a, user: ids.ownerA, rpc: (name, args, normal) =>
   name === 'tcg_dcg_invitation_by_code'
    ? {data: {...rows[0], registration_open: registrationOpen}, error: null}
    : normal(name, args)
  });
  try {

   assert.equal(s.d.querySelector('.portal-viewer-rule-text'), null);

   await until(() => s.navigations.length===1);
   assert.equal(s.navigations[0].body.code,codes.a);
   assert.equal(s.navigations[0].body.dcg,ids.a);
   assert.equal(s.navigations[0].body.carte,undefined);
   assert.equal(s.frames.length,0);
   assert.equal(s.w.location.hash,'#tcg');
   assert.equal(s.signedRequests.length, 0);
   assert.ok(!s.calls.some(({name, args}) =>
    ['tcg_dcg_join', 'tcg_dcg_join_by_code'].includes(name) || args.p_action === 'join'
   ));
  } finally { s.close(); }
 }
});

test('an owner resumes preparation from an invitation before launch', async () => {
 const pending = {...rows[0], launched: false};
 const s = page({hash: '#tcg/rejoindre/' + codes.a, user: ids.ownerA, rpc: (name, args, normal) => {
  if (name === 'tcg_dcg_invitation_by_code') return {data: pending, error: null};
  if (name === 'tcg_portal' && args.p_action === 'memberships') {
   return {data: {actor_id: ids.ownerA, data: {items: [{...pending, owner: true}]}}, error: null};
  }
  return normal(name, args);
 }});
 try {
  const action = () => s.d.querySelector('[data-portal-invitation-continue]');
  await until(action);
  assert.equal(action().textContent, 'Ouvrir mon DCG');
  action().click();
  await until(() => s.frames[0]?.location.href.startsWith('https://'));
  const [route, query] = new URL(s.frames[0].location.href).hash.split('?');
  assert.equal(route, '#/streamer');
  assert.equal(new URLSearchParams(query).get('commencer'), '1');
  assert.equal(s.signedRequests.length, 0);
 } finally { s.close(); }
});

test('a delayed owner lookup cannot grant the owner action to the next Twitch account', async () => {
 let finishOwnership;
 const s = page({hash: '#tcg/rejoindre/' + codes.a, user: ids.ownerA, rpc: (name, args, normal) => {
  if (name === 'tcg_portal' && args.p_action === 'memberships' && !finishOwnership) {
   return new Promise(resolve => {
    finishOwnership = () => resolve({
     data: {actor_id: ids.ownerA, data: {items: [{...rows[0], owner: true}]}}, error: null
    });
   });
  }
  return normal(name, args);
 }});
 try {
  const action = () => s.d.querySelector('[data-portal-invitation-continue]');
  await until(() => finishOwnership);
  assert.equal(action(), null);
  await s.auth(ids.ownerB);
  await until(() => action()?.textContent === 'Accepter');
  finishOwnership();
  await tick();
  assert.equal(action().textContent, 'Accepter');
  assert.equal(s.frames.length, 0);
 } finally { s.close(); }
});

test('a verification outage on an invitation preserves its link without demanding Twitch login',async()=>{
 const hash='#tcg/rejoindre/'+codes.a;
 let recovered=false;
 const s=page({hash,getUser:async()=>recovered
  ?{data:{user:{id:ids.shared}},error:null}
  :{data:{user:null},error:{status:500}}});
 try{
  const root=s.d.querySelector('#dcg-portal-root');
  await until(()=>root.querySelector('[data-portal-verify]'));
  assert.equal(root.querySelector('[data-portal-login]'),null);
  assert.equal(s.w.location.hash,hash);assert.equal(s.signed,0);
  recovered=true;root.querySelector('[data-portal-verify]').click();
  await until(()=>s.navigations.length===1);assert.equal(s.signed,0);
 }finally{s.close();}
});

test('l’accès direct et l’accueil chargent la même révision du relais de session',()=>{
 const versions=file=>[...read(file).matchAll(/src="modules\/dcg\/portal-session\.js([^"]*)"/g)].map(m=>m[1]);
 const home=versions('public/index.html');
 assert.equal(home.length,1);
 assert.match(home[0],/^\?rev=.+/);
 assert.deepEqual(versions('public/dcg-session.html'),home);
});

for(const mode of ['500','408','429','réseau','lecture locale','dernière vérification']){
 test('ouverture depuis Mes communautés, vérification indisponible puis reprise — '+mode,async t=>{
  const s=page();t.after(()=>s.close());
  const link=()=>s.d.querySelector('.portal-space[data-dcg]');
  await until(link);await tick();
  const actor=s.w.DEADELUSTV_AUTH.userId,auth=s.raw.auth;
  const saved=s.w.localStorage.getItem('sb-supabase-auth-token');
  const original={...auth};
  let reads=0;
  if(mode==='lecture locale'||mode==='dernière vérification'){
   auth.getSession=async()=>++reads===(mode==='lecture locale'?1:2)
    ?{data:{session:null},error:{status:503}}:original.getSession();
  }else auth.getUser=async()=>{
   if(mode==='réseau')throw new TypeError('Failed to fetch');
   return {data:{user:null},error:{status:Number(mode)}};
  };
  link().click();await tick();
  const alert=link().nextElementSibling;
  assert.equal(alert.getAttribute('role'),'alert');
  assert.match(alert.textContent,/momentanément indisponible/);
  assert.doesNotMatch(alert.textContent,/reconnecte|connecte-toi/i);
  assert.equal(s.navigations.length,0);assert.equal(s.frames.length,0);
  assert.equal(s.w.DEADELUSTV_AUTH.userId,actor);assert.equal(s.w.localStorage.getItem('sb-supabase-auth-token'),saved);
  assert.equal(s.w.sessionStorage.getItem('dcg:game-tab'),null);
  Object.assign(auth,original);link().click();await until(()=>s.navigations.length===1);
  assert.equal(alert.isConnected,false);assert.equal(s.signed,0);
 });
}

test('un jeton introuvable sans statut HTTP bloque le transfert de la communauté',async t=>{
 const s=page();t.after(()=>s.close());
 const link=()=>s.d.querySelector('.portal-space[data-dcg]');
 await until(link);await tick();
 s.raw.auth.getSession=async()=>({data:{session:null},error:{code:'refresh_token_not_found'}});
 link().click();await tick();
 const alert=link().nextElementSibling;
 assert.equal(alert.getAttribute('role'),'alert');
 assert.match(alert.textContent,/Reconnecte-toi avec Twitch/);
 assert.equal(s.navigations.length,0);assert.equal(s.frames.length,0);
 assert.equal(s.w.sessionStorage.getItem('dcg:game-tab'),null);
});

test('a stale portal session asks to reconnect and preserves the invitation',async()=>{
 const hash='#tcg/rejoindre/'+codes.a;
 let verified=false;
 const s=page({hash,getUser:async()=>verified
  ?{data:{user:{id:ids.shared}},error:null}
  :{data:{user:null},error:Object.assign(Error('Session expirée'),{status:401})}});
 try{
  await until(()=>s.d.querySelector('#dcg-portal-root [data-portal-login]'));
  const root=s.d.querySelector('#dcg-portal-root');
  assert.match(root.querySelector('[role="alert"]').textContent,/Reconnecte-toi avec Twitch/);
  assert.equal(root.querySelector('[data-portal-invitation-continue]'),null);
  assert.equal(s.frames.length,0);
  root.querySelector('[data-portal-login]').click();
  assert.equal(s.signed,1);
  assert.equal(s.w.location.hash,hash);

  verified=true;
  await s.auth(ids.shared);
  assert.equal(s.signedRequests.length,0);
  await until(()=>s.navigations.length===1);
  assert.equal(s.navigations[0].body.code,codes.a);
  assert.equal(s.frames.length,0);
 }finally{s.close();}
});

test('an invitation continues only with the same verified viewer as on the portal',async()=>{
 for(const replacement of [null,ids.onlyA]){
  let viewer=ids.shared;
  const hash='#tcg/rejoindre/'+codes.a;
  const s=page({memberships:[],hash,getUser:async()=>viewer
   ?{data:{user:{id:viewer}},error:null}
   :{data:{user:null},error:Object.assign(Error('Session expirée'),{status:401})}});
  try{
   const root=s.d.querySelector('#dcg-portal-root');
   await until(()=>root.querySelector('[data-portal-invitation-continue]'));
   viewer=replacement;
   root.querySelector('[data-portal-invitation-continue]').click();
   await until(()=>root.querySelector('[data-portal-login]'));
   assert.match(root.querySelector('[role="alert"]').textContent,/Reconnecte-toi avec Twitch/);
   assert.equal(s.frames.length,0);assert.equal(s.windows.length,0);
   assert.equal(s.w.location.hash,hash);
   assert.equal(s.w.sessionStorage.getItem('dcg:portal-approved-windows'),null);
   assert.equal(s.signedRequests.length,0);
  }finally{s.close();}
 }
});

test('legacy invitation validates its UUID pair before upgrading the destination to a short code',async()=>{
 for(const [dcg,registration_open,allowed] of [[ids.a,true,true],[ids.b,true,false],[ids.a,false,false]]){
  const s=page({memberships:[],hash:'#tcg/rejoindre/'+ids.a+'/'+ids.ownerA,rpc:(name,args,normal)=>{
   if(name!=='tcg_dcg_invitation')return normal(name,args);
   assert.equal(args.p_dcg_id,ids.a);
   assert.equal(args.p_invitation,ids.ownerA);
   return {data:{dcg_id:dcg,display_name:'Étoile A',registration_open,launched:false},error:null};
  }});
  try{
   await tick();
   const link=s.d.querySelector('[data-portal-invitation-continue]');
   assert.equal(Boolean(link),allowed);
   if(!link){assert.equal(s.frames.length,0);continue;}
   link.click();
   await until(()=>s.frames[0]?.location.href.startsWith('https://'));
   const params=new URLSearchParams(new URL(s.frames[0].location.href).hash.split('?')[1]);
   assert.equal(params.get('dcg'),null);
   assert.equal(params.get('invitation'),null);
   assert.equal(params.get('chaine'),codes.a);
   assert.equal(params.get('carte'),'viewer');
   assert.deepEqual({...s.calls.find(call=>call.name==='tcg_dcg_join').args},{p_dcg_id:ids.a,p_invitation:ids.ownerA});
  }finally{s.close();}
 }
});

test('fresh scoped URL can resume through login even when the community has closed registration',async()=>{
 const path='#tcg/ouvrir/'+codes.b+'/catalogue/collection/'+ids.ownerB+'/possession/owned';
 const s=page({hash:path,user:null,rpc:(name,args,normal)=>name==='tcg_dcg_invitation_by_code'
  ?{data:{dcg_id:ids.b,display_name:'Boréal B',registration_open:false,launched:true},error:null}:normal(name,args)});
 try{
  await until(()=>s.d.querySelector('#dcg-portal-root [data-portal-login]'));
  assert.match(s.d.querySelector('#dcg-portal-root h1').textContent,/Ouvrir Boréal B/);
  assert.doesNotMatch(s.d.querySelector('#dcg-portal-root').textContent,/Les inscriptions sont ouvertes/);
  s.d.querySelector('#dcg-portal-root [data-portal-login]').click();
  assert.equal(s.signed,1);
  assert.equal(s.w.location.hash,path);
  await s.auth(ids.shared);

  await until(()=>s.frames[0]?.location.href.startsWith('https://'));
  const url=new URL(s.frames[0].location.href),params=new URLSearchParams(url.hash.split('?')[1]);
  assert.equal(url.hash.split('?')[0],'#/catalogue');
  assert.equal(params.get('chaine'),codes.b);
  assert.equal(params.get('dcg'),null);
  assert.equal(params.get('collection'),ids.ownerB);
  assert.equal(params.get('possession'),'owned');
  assert.ok(params.get('portal_bridge'));
  assert.ok(s.calls.every(({name,args})=>name==='tcg_dcg_invitation_by_code'||name==='tcg_portal'&&args.p_action==='memberships'));
  assert.equal(s.signedRequests.length,0);
 }finally{s.close();}
});

test('a closed short-code invitation keeps join unavailable to a signed-in viewer',async()=>{
 const s=page({memberships:[],hash:'#tcg/rejoindre/'+codes.a,rpc:(name,args,normal)=>{
  if(name!=='tcg_dcg_invitation_by_code')return normal(name,args);
  return {data:{...rows[0],registration_open:false},error:null};
 }});
 try{
  const root=s.d.querySelector('#dcg-portal-root');
  await until(()=>root.textContent.includes('Les inscriptions de ce DCG sont fermées.'));
  assert.equal(root.querySelector('[data-portal-invitation-continue]'),null);
  assert.equal(s.signedRequests.length,0);
  assert.equal(s.frames.length,0);
 }finally{s.close();}
});

test('a double click joins once then opens a single frame',async()=>{
 let completeJoin;
 const s=page({memberships:[],hash:'#tcg/rejoindre/'+codes.a,rpc:(name,args,normal)=>name==='tcg_dcg_join_by_code'
  ?new Promise(resolve=>{completeJoin=()=>resolve(normal(name,args));}):normal(name,args)});
 try{
  const root=s.d.querySelector('#dcg-portal-root');
  await until(()=>root.querySelector('[data-portal-invitation-continue]'));
  const button=root.querySelector('[data-portal-invitation-continue]');
  button.click();button.click();
  await until(()=>completeJoin);
  assert.equal(s.frames.length,0);
  completeJoin();
  await until(()=>s.frames[0]?.location.href.includes('#/profil'));
  assert.equal(s.w.location.hash,'#tcg/jeu');
  assert.equal(s.windows.length,0);
  assert.deepEqual(s.signedRequests.map(c=>c.name),['tcg_dcg_join_by_code']);
 }finally{s.close();}
});

test('a refused admission keeps the rules on the invitation and retries only the signup',async()=>{
 let denied=true;
 const s=page({memberships:[],hash:'#tcg/rejoindre/'+codes.a,rpc:(name,args,normal)=>{
  if(name==='tcg_dcg_join_by_code'&&denied)return{error:{message:'Compte de recette Viewer non admis',code:'42501'}};
  return normal(name,args);
 }});
 try{
  const root=s.d.querySelector('#dcg-portal-root');
  await until(()=>root.querySelector('[data-portal-invitation-continue]'));
  root.querySelector('[data-portal-invitation-continue]').click();
  await until(()=>root.querySelector('[role="alert"]'));
  assert.match(root.querySelector('[role="alert"]').textContent,/compte Twitch n’est pas autorisé/);
  assert.equal(root.querySelector('[data-portal-invitation-continue]').textContent,'Accepter');
  assert.equal(root.querySelectorAll('.portal-viewer-rule-text li').length,5);
  assert.equal(s.frames.length,0);
  denied=false;
  root.querySelector('[data-portal-invitation-continue]').click();
  await until(()=>s.frames[0]?.location.href.includes('#/profil'));
  assert.deepEqual(s.signedRequests.map(c=>c.name),['tcg_dcg_join_by_code','tcg_dcg_join_by_code']);
 }finally{s.close();}
});

test('une collection par nom reste sélectionnée à l’ouverture du jeu et après F5',async()=>{
 for(const [route,label] of [['constellation','Viewers'],['catalogue','Mon DCG · Clips'],['constellation','L’Équipe été'],
  ['constellation','Le Crew'],['constellation','É'.repeat(96)+' + 2']]){
  let frameState;
  for(const reload of [false,true]){
   const hash=reload?'#tcg/jeu':'#tcg/ouvrir/'+codes.a+'/'+route+'/collection/'+encodeURIComponent(label)+'/possession/owned';
   const s=page({hash,frameState});
   try{
    await until(()=>s.frames.length||s.d.querySelector('#dcg-portal-root')?.textContent.includes('Lien indisponible'));
    assert.equal(s.frames.length,1,hash);
    const [path,query]=new URL(s.frames[0].location.href).hash.split('?');
    const fields=new URLSearchParams(query);
    assert.equal(path,'#/'+route);
    assert.equal(fields.get('chaine'),codes.a);
    assert.deepEqual(fields.getAll('collection'),[label]);
    assert.equal(fields.get('possession'),'owned');
    frameState=JSON.parse(JSON.stringify(s.w.history.state.dcgFrame));
    assert.equal(frameState.options.collection,label);
    assert.equal(frameState.id,ids.a);
    assert.equal(s.calls.some(call=>call.name==='tcg_dcg_join'),false);
   }finally{s.close();}
  }
 }
});

test('une fiche de la Constellation conserve son modèle et son DCG après ouverture et F5',async()=>{
 const carte='AF91CB3C-7442-413C-AF01-70108E239687';
 for(const [route,options] of [
  ['constellation',{carte}],['catalogue',{carte}],
  ['constellation',{collection:'Le Crew',carte,possession:'owned'}],
  ['catalogue',{collection:ids.b,carte}],['constellation',{carte,collection:'L’Équipe été'}]
 ]){
  const pairs=Object.entries(options).flat().map(encodeURIComponent).join('/');
  let frameState;
  for(const reload of [false,true]){
   const hash=reload?'#tcg/jeu':'#tcg/ouvrir/'+codes.a+'/'+route+'/'+pairs;
   const s=page({hash,frameState});
   try{
    await until(()=>s.frames.length||s.d.querySelector('#dcg-portal-root')?.textContent.includes('Lien indisponible'));
    assert.equal(s.frames.length,1,hash);
    const [path,query]=new URL(s.frames[0].location.href).hash.split('?');
    const fields=new URLSearchParams(query);
    assert.equal(path,'#/'+route);
    assert.equal(fields.get('chaine'),codes.a);
    frameState=JSON.parse(JSON.stringify(s.w.history.state.dcgFrame));
    assert.equal(frameState.id,ids.a);
    for(const [name,value] of Object.entries(options)){
     assert.deepEqual(fields.getAll(name),[value]);
     assert.equal(frameState.options[name],value);
    }
    assert.equal(fields.has('collection'),Object.hasOwn(options,'collection'));
    assert.ok(!s.calls.some(c=>c.name==='tcg_dcg_join'||c.name==='tcg_dcg_join_by_code'));
   }finally{s.close();}
  }
 }
});

test('resume refuses unknown routes and route parameters before any lookup',async()=>{
 for(const tail of ['https://example.invalid','rejoindre','catalogue/booster/'+ids.a,'catalogue/possession/owned/possession/owned',
  'constellation/carte/CREW','constellation/carte/'+ids.a+'/carte/'+ids.b,
  'catalogue/carte/'+ids.a+'%2Fpossession%2Fowned','constellation/collection/Clips/carte/invalide',
  'constellation/carte/'+ids.a+'/secret/fixture','marche/carte/'+ids.a,'profil/carte/'+ids.a,
  'constellation/collection/Clips/collection/'+ids.a,'catalogue/collection/%ZZ','constellation/collection/%2543lips',
  'constellation/collection/Clips%2Fpossession%2Fowned','constellation/collection/%20Clips','constellation/collection/'+('A'.repeat(101)),
  'constellation/collection/%31'+ids.a.slice(1),'constellation/collection/Clips/secret/fixture','marche/collection/Clips','marche/enchere/Clips']){
  const s=page({hash:'#tcg/ouvrir/'+codes.a+'/'+tail,user:null});
  try{
   await tick();
   assert.match(s.d.querySelector('#dcg-portal-root').textContent,/Lien indisponible/);
   assert.equal(s.calls.length,0);
   assert.equal(s.frames.length,0);
  }finally{s.close();}
 }
});

test('notification links resume the market, trade or news entry with its original filter',async()=>{
 for(const [route,key] of [['marche','enchere'],['echanges','offre'],['actualites','id']]){
  const s=page({hash:'#tcg/ouvrir/'+codes.a+'/'+route+'/'+key+'/'+ids.ownerA});
  try{

   await until(()=>s.frames[0]?.location.href.startsWith('https://'));
   const url=new URL(s.frames[0].location.href),params=new URLSearchParams(url.hash.split('?')[1]);
   assert.equal(url.hash.split('?')[0],'#/'+route);
   assert.equal(params.get('chaine'),codes.a);
   assert.equal(params.get(key),ids.ownerA);
   assert.equal(params.get('dcg'),null);
  }finally{s.close();}
 }
});

test('a quick tab switch keeps the live badge during focus, directory redraw and a delayed refresh',async()=>{
  let slow=false,release,reads=0;
  const wait=new Promise(resolve=>{release=resolve;});
  const s=page({async rpc(name,args,normal){
    if(name!=='tcg_portal'||args.p_action!=='live')return normal(name,args);
    reads++;
    if(slow)await wait;
    const result=await normal(name,args);
    result.data.data.checked_at=new Date().toISOString();
    if(slow)result.data.data.online=false;
    return result;
  }});
  const badges=()=>Array.from(s.d.querySelectorAll('[data-portal-live]:not([hidden])'),el=>el.dataset.portalLive);
  const visible=value=>{
    Object.defineProperty(s.d,'hidden',{value:!value,configurable:true});
    s.d.dispatchEvent(new s.w.Event('visibilitychange'));
  };
  try{
    await until(()=>badges().length===1);await tick();
    assert.deepEqual(badges(),['22002']);
    slow=true;
    visible(false);visible(true);
    assert.deepEqual(badges(),['22002']);
    s.w.dispatchEvent(new s.w.Event('focus'));await tick();
    assert.equal(reads,4);
    assert.deepEqual(badges(),['22002']);
    release();await tick();
    assert.deepEqual(badges(),[]);
  }finally{release();s.close();}
});

test('cold starts mask the portal before its deferred scripts, then restore each confirmed destination',async()=>{
 const html=read('public/index.html');
 assert.match(html.split('<body')[0],/<script src="modules\/dcg\/portal-entry\.js\?rev=images-05-1"><\/script>/);
 assert.match(read('public/modules/dcg/portal.css'),/html\[data-dcg-opening\] body\{visibility:hidden\}/);
 for(const [path,filters] of [['boosters',{}],['catalogue',{collection:ids.ownerA,possession:'owned'}],
  ['laboratoire',{tab:'skins'}],['echanges',{offre:ids.ownerB}],['marche',{enchere:ids.ownerA}],['profil',{}]]){
  const frameState={path,id:ids.a,actor:ids.shared,sid:ids.admin,options:{dcgCode:codes.a,...filters}};
  const s=page({hash:'#tcg/jeu',frameState});
  try{
   assert.equal(s.d.documentElement.hasAttribute('data-dcg-opening'),true);
   assert.equal(s.d.querySelector('#dcg-portal-root').childElementCount,0);
   await until(()=>s.frames.length);
   const target=new URL(s.frames[0].location.href);
   const params=new URLSearchParams(target.hash.split('?')[1]);
   assert.equal(target.hash.split('?')[0],'#/'+path);
   assert.equal(params.get('chaine'),codes.a);
   for(const [key,value] of Object.entries(filters))assert.equal(params.get(key),value);
   assert.equal(s.d.documentElement.hasAttribute('data-dcg-opening'),false);
   assert.equal(s.frames.length,1);
   assert.equal(s.calls.some(call=>call.args?.p_action==='memberships'),false);
  }finally{s.close();}
 }
});

test('wrong actor, expired session and invalid frame state all release the portal without a game',async()=>{
 const valid={id:ids.a,actor:ids.shared,sid:ids.admin,path:'boosters',options:{dcgCode:codes.a}};
 for(const [user,frameState] of [[ids.onlyA,valid],[null,valid],[ids.shared,{...valid,sid:ids.onlyA}],[ids.shared,null]]){
  const s=page({hash:'#tcg/jeu',user,frameState});
  try{
   await until(()=>s.w.location.hash==='#tcg');
   assert.equal(s.d.documentElement.hasAttribute('data-dcg-opening'),false);
   assert.equal(s.frames.length,0);
  }finally{s.close();}
 }
});

test('a legacy direct URL requires a matching membership and keeps only validated filters',async()=>{
 for(const member of [true,false]){
  const s=page({hash:'#tcg/ouvrir/'+ids.b+'/catalogue/possession/owned',user:member?ids.shared:ids.onlyA});
  try{
   await until(()=>!s.d.documentElement.hasAttribute('data-dcg-opening'));
   assert.equal(s.frames.length,member?1:0);
   if(member){
    assert.equal(s.w.history.state.dcgFrame.id,ids.b);
    assert.equal(s.w.history.state.dcgFrame.options.possession,'owned');
    assert.equal(s.w.history.state.dcgFrame.options.dcgCode,codes.b);
   }
   assert.equal(s.signedRequests.length,0);
  }finally{s.close();}
 }
});

test('a member can resume an invitation but a consumable common booster still waits for a click',async()=>{
 const a=page({hash:'#tcg/rejoindre/'+codes.a});
 try{
  await until(()=>a.navigations.length===1);
  assert.equal(a.navigations[0].body.code,codes.a);
  assert.equal(a.w.location.hash,'#tcg');
  assert.equal(a.frames.length,0);
  assert.equal(a.signedRequests.length,0);
  assert.equal(a.w.history.length,1);
 }finally{a.close();}
 const s=page({hash:'#tcg/ouvrir/'+codes.b+'/communes/booster/'+ids.ownerB});
 try{
  await until(()=>s.d.querySelector('[data-portal-invitation-continue]'));
  assert.equal(s.frames.length,0);
  assert.equal(s.d.documentElement.hasAttribute('data-dcg-opening'),false);
  s.d.querySelector('[data-portal-invitation-continue]').click();
  await until(()=>s.frames.length);
  assert.equal(s.w.history.state.dcgFrame.options.booster,ids.ownerB);
  assert.equal(s.signedRequests.length,0);
 }finally{s.close();}
});
