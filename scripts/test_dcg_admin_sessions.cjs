'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');const{JSDOM}=require('jsdom');
const source=fs.readFileSync('public/modules/dcg/portal-session.js','utf8'),tcgSource=process.env.DCG_TCG_BROKER_PATH?fs.readFileSync(process.env.DCG_TCG_BROKER_PATH,'utf8'):null,site='https://deadelustv.pages.dev',game='https://tcg.yekelle-boulet.workers.dev';
const id=n=>'30000000-0000-4000-8000-'+String(n).padStart(12,'0'),admin=id(1),viewer=id(2),sid=id(3),dcg=id(4),nonce=id(5);
const jwt=user=>['e30',Buffer.from(JSON.stringify({sub:user,session_id:sid})).toString('base64url'),'FICTION'].join('.');const tick=()=>new Promise(r=>setImmediate(r));
function portal(kind){const dom=new JSDOM(kind==='admin'?'<body data-admin-auth></body>':'<body></body>',{url:site+(kind==='admin'?'/admin/dcg-auth.html':'/'),runScripts:'outside-only'}),w=dom.window,counts={admin:0,viewer:0};let current=true;const user=kind==='admin'?admin:viewer;
 const client={auth:{getUser:async()=>({data:{user:current?{id:user}:null}}),getSession:async()=>({data:{session:current?{user:{id:user},access_token:jwt(user),refresh_token:'NEVER_TRANSFER',expires_at:9999999999}:null}}),signOut:async()=>{counts[kind]++;current=false;w.dispatchEvent(new w.CustomEvent(kind==='admin'?'dcg:admin-auth-change':'deadelustv:auth-change',{detail:{userId:null}}));return{error:null};}}};
 const forbidden=()=>{throw Error('Wrong realm client selected');};if(kind==='admin'){w.DCGAdminAuth={getClient:async()=>client,signOut:()=>client.auth.signOut({scope:'local'})};w.DEADELUSTV_AUTH={getClient:forbidden};}else{w.DEADELUSTV_AUTH={getClient:async()=>client};w.DCGAdminAuth={getClient:forbidden};}
 const createElement=w.document.createElement.bind(w.document);
 let child=null;
 w.document.createElement=(tag,...args)=>{
  const element=createElement(tag,...args);
  if(tag==='iframe'){
   child={location:{get href(){return element.src;}},messages:[],postMessage(value,origin){this.messages.push({value,origin});}};
   Object.defineProperty(element,'contentWindow',{value:child});
  }
  return element;
 };
 w.open=()=>{throw Error('Viewer navigation should stay in this tab');};
 w.eval(source);
 function request(child,{realm=kind,action='read',nonce:customNonce,origin=game}={}){const p=new URLSearchParams(new URL(child.location.href).hash.split('?')[1]),e=new w.MessageEvent('message',{origin,data:{kind:'dcg-session-request',realm,nonce:customNonce||p.get('portal_bridge'),dcg:kind==='admin'?null:dcg,request:crypto.randomUUID(),action}});Object.defineProperty(e,'source',{value:child});w.dispatchEvent(e);}
 return{w,client,counts,request,get child(){return child;},close:()=>w.close()};}


test('Viewer broker transfers only its own access token and matches the companion source',async()=>{if(tcgSource!==null)assert.equal(source,tcgSource);const v=portal('viewer');try{await v.w.DCGSession.openGame(dcg);const child=v.child;v.request(child);await tick();assert.equal(child.messages[0].value.session.user.id,viewer);assert.equal(child.messages[0].value.session.refresh_token,undefined);assert.equal(v.w.sessionStorage.getItem('dcg:admin-approved-windows'),null);}finally{v.close();}});
test('an Admin realm, foreign origin, unknown window or nonce cannot ask the Viewer broker for a session',async()=>{const v=portal('viewer');try{await v.w.DCGSession.openGame(dcg);const child=v.child;for(const opts of [{realm:'admin'},{origin:'https://foreign.invalid'},{nonce:id(99)}])v.request(child,opts);await tick();assert.equal(child.messages.length,0);assert.equal(v.counts.viewer,0);v.request(child);await tick();assert.equal(child.messages[0].value.session.user.id,viewer);}finally{v.close();}});
test('dedicated Admin navigation installs no cross-origin session-message responder',async()=>{const d=new JSDOM('<body></body>',{url:'https://dcg-admin-test.yekelle-boulet.workers.dev/#/admin?central=1',runScripts:'outside-only'});try{let calls=0;d.window.DCGAdminBoundary={isAdminOrigin:true,href:()=> 'https://dcg-admin-test.yekelle-boulet.workers.dev/#/admin?central=1',login:'/admin-auth.html'};d.window.DEADELUSTV_AUTH={getClient:()=>{throw Error('Viewer client unavailable on Admin origin');}};d.window.eval(source);assert.equal(d.window.DCGSession.kind,'admin');const e=new d.window.MessageEvent('message',{origin:game,data:{kind:'dcg-session-request',realm:'admin',nonce:id(6),request:id(7),action:'read',dcg:null}});Object.defineProperty(e,'source',{value:{postMessage(){calls++;}}});d.window.dispatchEvent(e);await tick();assert.equal(calls,0);}finally{d.window.close();}});
test('Viewer signout still closes only its approved windows',async()=>{const v=portal('viewer');try{await v.w.DCGSession.openGame(dcg);const child=v.child;v.request(child,{action:'signout'});await tick();assert.equal(v.counts.viewer,1);assert.ok(child.messages.some(x=>x.value.kind==='dcg-session-ended'));assert.equal(v.w.sessionStorage.getItem('dcg:portal-approved-windows'),'[]');}finally{v.close();}});
