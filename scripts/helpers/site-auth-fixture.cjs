'use strict';
const fs = require('node:fs');
const {JSDOM, ResourceLoader} = require('jsdom');
const read = file => fs.readFileSync(file, 'utf8');
const tick = async () => { for (let i = 0; i < 15; i++) await new Promise(resolve => setImmediate(resolve)); };
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => {resolve=a; reject=b;}); return {promise,resolve,reject}; };
function fixture({user='alice', rights={}, origin='http://localhost:4173', search='', stored=false,
  blockedStorage=false, authSource=read('public/assets/site-auth.js'),
  newsSource=read('public/modules/phasmophobia/news-access.js'), news=true, contact=false}={}) {
  class OfflineResources extends ResourceLoader { fetch() { return null; } }
  const dom = new JSDOM(read('public/index.html'), {url:origin+'/'+search+'#accueil',runScripts:'outside-only',resources:new OfflineResources()});
  const w = dom.window, calls=[], events=[], handlers={}, timers=new Map();
  // Drive disclosure events explicitly: do not mix jsdom's native timer with
  // the controlled clock and accidentally dispatch two toggle events.
  const newsRoot=w.document.querySelector('[data-phasma-section="news"]');
  let newsOpen=newsRoot.open;
  Object.defineProperty(newsRoot,'open',{get:()=>newsOpen,set:value=>{newsOpen=Boolean(value);}});
  let now=Date.parse('2026-12-02T12:00:00Z'), timerId=0, callback, created=0, clientOptions=null, revision=0, sid='session-1';
  let actor=user, permissions={...rights}, expires=now+3600000, provider='FICTION_TWITCH';
  const currentUser = () => actor ? {id:actor,user_metadata:{preferred_username:actor,avatar_url:'https://avatars.example.test/'+actor+'.png',role:'admin'}} : null;
  const token = () => 'e30.'+Buffer.from(JSON.stringify({session_id:sid,sub:actor,rev:revision})).toString('base64url')+'.FICTION';
  const session = () => actor ? {user:currentUser(),access_token:token(),provider_token:provider,expires_at:expires/1000} : null;
  w.Date = class extends Date { constructor(...args){ super(...(args.length?args:[now])); } static now(){return now;} };
  w.setTimeout = (fn,ms=0) => {const id=++timerId;timers.set(id,{fn,at:now+Number(ms)});return id;};
  w.clearTimeout = id => timers.delete(id);
  w.setInterval = (fn,ms) => {const id=++timerId;timers.set(id,{fn,at:now+ms,period:ms});return id;};
  w.clearInterval = w.clearTimeout;
  w.AbortSignal = {timeout:()=>new AbortController().signal};
  const call = async (name, fallback, args) => {
    const item={name,user:actor,session:sid,at:now,args}; calls.push(item);
    return handlers[name] ? handlers[name](item) : fallback();
  };
  const client={auth:{
    onAuthStateChange(fn){callback=fn;},
    getSession:()=>call('session',()=>({data:{session:session()}})),
    getUser:()=>call('user',()=>({data:{user:currentUser()}})),
    signOut:async()=>{actor=null;callback?.('SIGNED_OUT',null);return {error:null};},
    signInWithOAuth:args=>call('oauth',()=>({error:null}),args)
  },
  from(table){
    if(!['phasmo_news_editors','phasmo_news_admins','phasmo_journal_admins','phasmo_journal_editors'].includes(table))
      throw Error('Table outside the account menu');
    return {select(){return this;},eq(key,value){this.user=value;return this;},maybeSingle(){
    return call(table,()=>({data:{enabled:permissions[table]===true},error:null}),{user:this.user});
  }};},
  rpc:(name,args)=>call(name,()=>name==='site_notifications'?{error:{code:'PGRST202'}}:
      {data:name==='tcg_is_admin'?permissions.admin===true:{staff:permissions.staff===true,permissions:false,my_unread:2,new_count:1,updates_count:0},error:null},args)};
  const projectUrl=authSource.match(/\bconst PROJECT_URL = '([^']+)';/)?.[1];
  const crewUrl=authSource.match(/\bfetch\('([^']+\/functions\/v1\/crew-twitch-access)'/)?.[1];
  if(!projectUrl||!crewUrl)throw Error('Missing configuration in site-auth fixture');
  const authStorageKey='sb-'+new URL(projectUrl).hostname.split('.')[0]+'-auth-token';
  w.supabase={createClient(url,key,options){created++;clientOptions=options;return client;}};
  w.fetch=async (url,options) => {
    if (url !== crewUrl) throw Error('Unexpected simulated URL');
    const args=JSON.parse(options.body), result=await call('crew:'+args.action,()=>({role:permissions.crew||null,
      expires_at:new Date(now+(permissions.crewTTL??300000)).toISOString(),
      ...(args.action==='session'?{session:{access_token:'FICTION_CREW',refresh_token:'FICTION_REFRESH'}}:{})}),args);
    return {ok:result.ok!==false,json:async()=>result};
  };
  for(const name of ['deadelustv:auth-change','deadelustv:permissions-change']) w.addEventListener(name,e=>events.push({name,detail:e.detail}));
  if(stored) w.localStorage.setItem(authStorageKey,'FICTITIOUS_HINT');
  if(blockedStorage) Object.defineProperty(w,'localStorage',{get(){throw Error('Storage disabled');}});
  w.eval(authSource);
  if(news) w.eval(newsSource);
  if(contact){
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    w.HTMLDialogElement.prototype.close=function(){this.open=false;};
    const script=w.document.createElement('script');script.dataset.contactHost='site';
    Object.defineProperty(w.document,'currentScript',{get:()=>script});
    w.eval(read('public/assets/contact-centre.js'));
  }
  const api=w.DEADELUSTV_AUTH;
  const $ = id => w.document.getElementById(id);
  const permissionsCount=()=>calls.filter(c=>c.name.startsWith('phasmo_')||c.name.startsWith('crew:')||c.name==='tcg_is_admin').length;
  return {w,dom,api,client,calls,events,handlers,$,permissionsCount,get created(){return created;},get clientOptions(){return clientOptions;},get now(){return now;},
    rights(value){permissions={...value};},
    silentChange(id){actor=id;sid='unannounced-session';revision++;},
    jump(ms){now+=ms;},
    click(){ $('site-account-toggle').click(); },
    openNews(open=true){const el=w.document.querySelector('[data-phasma-section="news"]');if(open)w.document.getElementById('page-phasmophobia').hidden=false;el.open=open;el.dispatchEvent(new w.Event('toggle'));},
    newsPage(visible){w.document.getElementById('page-phasmophobia').hidden=!visible;},
    visibility(value){Object.defineProperty(w.document,'visibilityState',{configurable:true,value});w.document.dispatchEvent(new w.Event('visibilitychange'));},
    signedIn({rotateToken=false}={}){if(rotateToken)revision++;callback?.('SIGNED_IN',session());},
    change(id,{event=id?'SIGNED_IN':'SIGNED_OUT',sessionId='session-2',expiresIn=3600000}={}){
      actor=id;sid=sessionId;expires=now+expiresIn;revision++;callback?.(event,session());
    },
    renew(){revision++;callback?.('TOKEN_REFRESHED',session());},
    expireIn(ms){expires=now+ms;callback?.('USER_UPDATED',session());},
    async advance(ms){
      const end=now+ms;
      for(let limit=0;limit<200;limit++){
        const due=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
        if(!due){now=end;await tick();return;}
        now=Math.max(now,due[1].at);timers.delete(due[0]);
        if(due[1].period)timers.set(due[0],{...due[1],at:now+due[1].period});
        due[1].fn();await tick();
      }
      throw Error('Timer loop');
    },
    close(){timers.clear();w.close();}
  };
}
module.exports={fixture,tick,deferred};
