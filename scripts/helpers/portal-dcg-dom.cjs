'use strict';
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const ids={a:'11111111-1111-4111-8111-111111111111',b:'22222222-2222-4222-8222-222222222222',shared:'33333333-3333-4333-8333-333333333333',onlyA:'44444444-4444-4444-8444-444444444444',ownerA:'55555555-5555-4555-8555-555555555555',ownerB:'66666666-6666-4666-8666-666666666666',admin:'77777777-7777-4777-8777-777777777777'};
const codes={a:'k7m2p4',b:'n4z8q2'};
const codesById={[ids.a]:codes.a,[ids.b]:codes.b};
const rows=[{dcg_id:ids.a,display_name:'Étoile A',broadcaster_id:'11001',avatar_url:'https://example.invalid/a.png',launched:true,registration_open:true},{dcg_id:ids.b,display_name:'Boréal B',broadcaster_id:'22002',avatar_url:null,launched:true,registration_open:true}];
const tick=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
async function until(fn,message='UI condition timed out'){for(let i=0;i<150;i++){if(await fn())return;await new Promise(r=>setTimeout(r,8));}throw Error(message);}
function page(options={}){
 const errors=[],v=new VirtualConsole();v.on('jsdomError',e=>{if(!/navigation|canvas|scrollTo|scrollIntoView/i.test(e.message))errors.push(e);});
 const dom=new JSDOM(read('public/index.html'),{url:'https://deadelustv.pages.dev/'+(options.search||'')+(options.hash||'#tcg'),runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:v});
 const w=dom.window,d=w.document,calls=[],passes=[],windows=[],frames=[],signedRequests=[];let actor=options.user===undefined?ids.shared:options.user,token='eyJhbGciOiJOT05FX0ZJQ1RJT05fT05MWSJ9.'+Buffer.from(JSON.stringify({session_id:ids.admin})).toString('base64url')+'.FICTION',signed=0;
 const navigations=[];
 w.HTMLFormElement.prototype.submit=function(){
  const event=new w.Event('formdata');
  event.formData=new w.FormData(this);
  this.dispatchEvent(event);
  navigations.push({url:new URL(this.action),target:this.target,method:this.method,body:Object.fromEntries(event.formData)});
 };
 if(options.frameState)w.history.replaceState({dcgFrame:options.frameState},'',w.location.href);
 w.DEADELUSTV_CONFIG={};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.crypto.randomUUID=crypto.randomUUID;
 w.DEADELUSTV_TWITCH={sync(){}};
 w.DEADELUSTV_CREW={render(){},cancel(){}};w.DEADELUSTV_PAVILLON={render(){},cancel(){}};
 w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
 w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});w.fetch=async()=>({ok:true,json:async()=>({})});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.open=(url,name)=>{const child={location:{href:url},document:{body:{}},sessionStorage:new Map(),closed:false,name,messages:[],focus(){},postMessage(value,origin){this.messages.push({value,origin});},close(){this.closed=true;}};child.sessionStorage.setItem=child.sessionStorage.set;windows.push(child);return child;};
 const createElement=d.createElement.bind(d);
 d.createElement=(tag,...args)=>{
  const element=createElement(tag,...args);
  if(tag==='iframe'){
   const messages=[];
   const target={messages,location:{get href(){return element.src||'about:blank';}},
    get closed(){return !element.isConnected;},postMessage(value,origin){messages.push({value,origin});}};
   Object.defineProperty(element,'contentWindow',{value:target});
   frames.push(target);
  }
  return element;
 };
 if(options.opener)w.opener=options.opener;
 for(const [key,value] of Object.entries(options.sessionStorage||{}))w.sessionStorage.setItem(key,value);
 const members=()=>actor===ids.shared?rows:actor===ids.onlyA||actor===ids.ownerA?[rows[0]]:actor===ids.ownerB?[rows[1]]:[];
 const owned=()=>members().map(s=>({...s,owner:actor===ids.ownerA&&s.dcg_id===ids.a||actor===ids.ownerB&&s.dcg_id===ids.b,listed:false}));
 const offer={id:'88888888-8888-4888-8888-888888888888',version:'99999999-9999-4999-8999-999999999999',name:'Univers commun',price:5,cards_per_booster:3};
 const commonState=()=>({actor_id:actor,boosters:[],copies:[],trades:[],can_vote:[ids.ownerA,ids.ownerB].includes(actor),ballots:[{id:ids.a,title:'Choix de collection',options:[offer.id,ids.b],labels:{[offer.id]:'Univers commun',[ids.b]:'Autre collection'},choice:null}]});
 const normal=async(name,args)=>{
  if(name==='tcg_streamer_access')return{data:{actor_id:actor,status:options.streamerAccess||'not_admitted'},error:null};
  if(name==='tcg_portal_directory')return{data:options.directory||rows,error:null};
  if(name==='tcg_dcg_route_codes')return{data:args.p_dcg_ids.filter(dcg_id=>codesById[dcg_id]).map(dcg_id=>({dcg_id,code:codesById[dcg_id]})),error:null};
  if(name==='tcg_dcg_invitation_by_code')return{data:rows.find(row=>codesById[row.dcg_id]===args.p_code)||null,error:null};
  if(name==='tcg_dcg_join_by_code'||name==='tcg_dcg_join'){
   const dcg=args.p_dcg_id||rows.find(row=>codesById[row.dcg_id]===args.p_code)?.dcg_id;
   return{data:{actor_id:actor,dcg_id:dcg,membership:'active'},error:null};
  }
  if(name==='tcg_portal'){
   let data;if(args.p_action==='memberships')data={items:options.memberships??owned()};
   else if(args.p_action==='live')data={dcg_id:args.p_payload.dcg_id,broadcaster_id:rows.find(s=>s.dcg_id===args.p_payload.dcg_id).broadcaster_id,online:args.p_payload.dcg_id===ids.b};
   else if(args.p_action==='general_xp')data={scope:'general',total:30,level:2};else if(args.p_action==='listing')data={listed:args.p_payload.listed};else data={};
   return{data:{actor_id:actor,data},error:null};
  }
  if(name==='tcg_dcg_rpc'){
   const s=rows.find(s=>s.dcg_id===args.p_dcg_id);let data;
   if(args.p_rpc==='tcg_my_xp')data={scope:'streamer',broadcaster_id:s.broadcaster_id,total:30,level:2};
   else if(args.p_rpc==='tcg_my_boosters')data={available:s.dcg_id===ids.a?7:9,shop:{dust:{scope:'streamer',broadcaster_id:s.broadcaster_id,balance:s.dcg_id===ids.a?200:300}}};
   else if(args.p_rpc==='tcg_my_dust')data={scope:'streamer',broadcaster_id:s.broadcaster_id,balance:s.dcg_id===ids.a?200:300};else throw Error('Unexpected DCG operation');
   return{data:{actor_id:actor,dcg_id:s.dcg_id,data},error:null};
  }
  if(name==='tcg_portal_stats')return{data:{actor_id:actor,stats_since:'2026-11-27T00:00:00Z',boosters_opened:12,booster_hits:2,alkahests_earned:120,activity_days:3,boosters_purchased:4,legendary_cards:5,dissolved_alkahests:65,distinct_cards:29,exclusive_cards:0},error:null};
  if(name==='tcg_portal_inventory')return{data:{actor_id:actor,items:options.inventory||[],total:(options.inventory||[]).length,total_copies:(options.inventory||[]).length,next_offset:null},error:null};
  if(name==='tcg_common_catalogue')return{data:[offer],error:null};
  if(name==='tcg_common')return{data:args.p_action==='state'?commonState():{actor_id:actor,recorded:true},error:null};
  if(name==='tcg_common_admin')return{data:null,error:{code:'42501',message:'Central Admin required'}};
  throw Error('Historical or unexpected RPC refused: '+name);
 };
 const raw={auth:{getUser:options.getUser||(async()=>({data:{user:actor?{id:actor,user_metadata:{preferred_username:'Compte fictif'}}:null},error:null})),getSession:async()=>({data:{session:actor?{user:{id:actor},access_token:token,refresh_token:'NEVER_TRANSFER_THIS'}:null},error:null}),signOut:async()=>{actor=null;return{error:null};}},
  rpc(name,args={}){
   const headers={};
   const result=Promise.resolve().then(()=>{
    calls.push({name,args});
    if(headers.Authorization)signedRequests.push({name,authorization:headers.Authorization});
    return options.rpc?options.rpc(name,args,normal):normal(name,args);
   });
   result.setHeader=(key,value)=>{headers[key]=value;return result;};
   return result;
  },
  functions:{invoke:async(name,args)=>{calls.push({name,args});return{data:{actor_id:actor,data:{status:'recorded',step:1,gains:[]}},error:null};}},
  from(){throw Error('Historical table read refused');}};
 w.DEADELUSTV_AUTH={get userId(){return actor;},getClient:async()=>raw,signIn(params){signed++;options.onSignIn?.(params);}};
 if(actor)w.localStorage.setItem('sb-supabase-auth-token','FICTITIOUS_SESSION_HINT');
 w.DCGDailyPass={mount:(node,opts)=>passes.push({node,opts}),unmount(){}};
 for(const file of ['portal-entry','config','portal-session','portal-client','dcg-xp','dcg-xp-rewards','dcg-xp-pass','portal-stock','portal-live','profile','common','portal'])w.eval(read('public/modules/dcg/'+file+'.js'));
 // Ces tests de rendu partent d’un accès déjà autorisé. Le verrou est testé avec et sans réponse serveur.
 if (options.gate) {
  w.AbortSignal.timeout=AbortSignal.timeout;
  w.fetch=options.gate;
  w.eval(read('public/assets/dcg-portal-access.js'));
 } else w.DCGPortalAccess=w.DEADELUSTV_DCG;
 w.eval(read('public/assets/app.js'));
 return{w,d,dom,calls,passes,windows,frames,navigations,errors,raw,offer,ids,rows,signedRequests,get signed(){return signed;},get actor(){return actor;},setToken(value){token=value;},
  async go(hash){w.location.hash=hash;w.dispatchEvent(new w.HashChangeEvent('hashchange'));await tick();},
  async auth(id){actor=id;if(id)w.localStorage.setItem('sb-supabase-auth-token','FICTITIOUS_SESSION_HINT');else w.localStorage.clear();w.dispatchEvent(new w.CustomEvent('deadelustv:auth-change',{detail:{authenticated:!!id,userId:id}}));await tick();},
  close(){w.DCGPortalView?.cancel?.();w.DCGCommon?.unmount();w.DCGProfile?.unmount();dom.window.close();}};
}
module.exports={page,read,ids,codes,rows,tick,until};
