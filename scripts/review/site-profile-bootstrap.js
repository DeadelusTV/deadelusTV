/* Review-only provider. Every identity and response below is fictitious. */
(() => {
  'use strict';
  const realFetch=window.fetch.bind(window),NativeDate=window.Date,nativeTimeout=window.setTimeout.bind(window);
  let now=NativeDate.parse('2026-12-02T12:00:00Z'),id=0,callback,actor='review-account-01';
  const timers=new Map(),calls=[],violations=[];
  window.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}};
  window.setTimeout=(fn,ms=0,...args)=>ms>=15000?(timers.set(--id,{fn:()=>fn(...args),at:now+ms}),id):nativeTimeout(fn,ms,...args);
  const nativeClear=window.clearTimeout.bind(window);
  window.clearTimeout=timer=>{if(timers.has(timer))timers.delete(timer);else nativeClear(timer);};
  window.setInterval=()=>0;window.clearInterval=()=>{};
  const forbidden=()=>{violations.push('forbidden-transport');throw Error('Network forbidden in review');};
  window.XMLHttpRequest=class{open(){forbidden();}};window.WebSocket=class{constructor(){forbidden();}};window.EventSource=window.WebSocket;
  navigator.sendBeacon=forbidden;
  document.addEventListener('securitypolicyviolation',e=>violations.push('CSP:'+e.violatedDirective));
  document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault();},true);
  // The production code requires HTTPS avatar metadata. Map this one fictional
  // URL to a local SVG before assigning the browser image request.
  const src=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{get:src.get,set(value){
    if(value==='https://avatar.invalid/fictitious.svg')value='/avatar.svg';
    if(new URL(value,location.href).origin!==location.origin)forbidden();
    src.set.call(this,value);
  }});
  const user=()=>actor?{id:actor,user_metadata:{preferred_username:'Compte Fictif 01',avatar_url:'https://avatar.invalid/fictitious.svg'}}:null;
  const session=()=>actor?{user:user(),access_token:'FICTION_REVIEW_ONLY',expires_at:(now+3600000)/1000}:null;
  let failure=false;
  const record=name=>calls.push({name,at:now});
  const client={auth:{onAuthStateChange(fn){callback=fn;},getSession:async()=>({data:{session:session()}}),getUser:async()=>{record('identity');return {data:{user:user()}};},signInWithOAuth:async()=>({error:null}),signOut:async()=>{actor=null;callback?.('SIGNED_OUT',null);return {error:null};}},
    from(table){return{select(){return this;},eq(){return this;},maybeSingle:async()=>{record(table);if(failure)throw Error('Simulated outage');return {data:{enabled:true}};}};},
    rpc:async name=>{record(name);return{data:name==='tcg_is_admin'?true:{staff:true,permissions:false,my_unread:2,new_count:0,updates_count:0}};}};
  window.supabase={createClient:()=>client};
  window.fetch=async (url,options={})=>{
    if(url==='https://qonkgfbxmtmmwdjzyxuf.supabase.co/functions/v1/crew-twitch-access'){
      record('crew:'+JSON.parse(options.body).action);if(failure)throw Error('Simulated outage');
      return{ok:true,json:async()=>({role:'helper',expires_at:new NativeDate(now+300000).toISOString()})};
    }
    const local=new URL(url,location.href);
    if(local.origin===location.origin&&local.pathname==='/evidence'&&options.method==='POST')return realFetch(url,options);
    return forbidden();
  };
  localStorage.clear();sessionStorage.clear();
  localStorage.setItem('sb-eodtxlhnfzyapkyvvxdi-auth-token','FICTITIOUS_HINT');
  window.REVIEW_PROVIDER={calls,violations,nativeTimeout,get now(){return now;},async advance(ms){const end=now+ms;for(let limit=0;limit<200;limit++){
    const due=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
    if(!due){now=end;return;}now=Math.max(now,due[1].at);timers.delete(due[0]);due[1].fn();for(let i=0;i<20;i++)await Promise.resolve();
  }throw Error('Timer loop');},fail(){failure=true;}};
})();
