import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

const source=await readFile(new URL('../supabase/functions/phasmo-journal-release/index.ts',import.meta.url),'utf8');
const executable=stripTypeScriptTypes(source.replace(/^import .*;\r?\n/,''));
const admin='https://dcg-admin-test.yekelle-boulet.workers.dev';
const site='https://www.deadelustv.com';
const document={version:7,elements:[],fonts:[],records:[],folders:[]};

function fixture({enabled=true,tail=null,proof=null,secondMediaFails=false}={}){
 const actor=randomUUID(),sid=randomUUID(),ticket=randomUUID(),events=[],buckets=new Map();
 const object=Buffer.from('GIF89a fixture', 'ascii');
 const hash=createHash('sha256').update(object).digest('hex');
 const image='images/'+actor+'/'+hash+'.gif';
 const payload={...document,elements:[{kind:'image',image:'journal-storage://'+image}]};
 const manifest=[{kind:'images',source:payload.elements[0].image,path:image,hash,extension:'gif',mime:'image/gif',size:object.length}];
 buckets.set('phasmo-journal-draft-assets',new Map([[image,new Blob([object],{type:'image/gif'})]]));
 buckets.set('phasmo-journal-public-assets',new Map());
 let failedPath=null;
 if(secondMediaFails){
  const bytes=Buffer.from('GIF89a second fixture','ascii'), secondHash=createHash('sha256').update(bytes).digest('hex');
  const path='images/'+actor+'/'+secondHash+'.gif',source='journal-storage://'+path;
  buckets.get('phasmo-journal-draft-assets').set(path,new Blob([bytes],{type:'image/gif'}));
  manifest.push({kind:'images',source,path,hash:secondHash,extension:'gif',mime:'image/gif',size:bytes.length});
  payload.elements.push({kind:'image',image:source});
  failedPath='images/releases/5/'+secondHash+'.gif';
 }
 let handler;
 const token={admin:'dedicated-mfa',site:'twitch-verified',bad:'invalid'};
 const state={candidate:{source_preview_revision:6,source_preview_release:3,payload,asset_manifest:manifest},live:{visibility:'live',release_number:4}};
 const query=(table)=>{
  let data;
  switch(table){
   case 'phasmo_journal_admins': data={enabled:true};break;
   case 'phasmo_journal_production_release_controls': data={activation_enabled:true,reserved_token:null};break;
   case 'phasmo_journal_production_candidates': data=state.candidate;break;
   case 'phasmo_journal_preview_publications': data={payload,source_revision:6,release_number:3};break;
   case 'phasmo_journal_production_publications': data=state.live;break;
   case 'phasmo_journal_production_publication_history': data=[{release_number:4}];break;
   default:throw Error(table);
  }
  const response={data,error:null};
  return {select(){return this;},eq(){return this;},upsert(){return this;},order(){return this;},limit(){return response;},
   single(){return response;},maybeSingle(){return {...response,data:Array.isArray(data)?data[0]:data};}};
 };
 function createClient(_url,key,options){
  if(key==='fixture-public'){
   const sent=options.global.headers.Authorization;
   return {async rpc(name,params){
    events.push([name,params]);
    if(name==='site_phasmo_official')return {data:{actor_id:actor,session_id:sid,dedicated:sent==='Bearer '+token.admin,book_release:sent!=='Bearer revoked'},error:null};
    if(name==='site_phasmo_release_ticket')return {data:{ticket},error:null};
    throw Error(name);
   }};
  }
  assert.equal(key,'fixture-service');
  return {auth:{getUser:async credential=>credential===token.bad?{data:{},error:Error('Invalid')}:{data:{user:{id:actor}},error:null}},
   from:query,async rpc(name,params){
    events.push([name,params]);
    if(name==='site_phasmo_official_cutover')return {data:enabled,error:null};
    if(name==='site_phasmo_release_evidence'){
     assert.deepEqual(params,{p_ticket:ticket,p_actor:actor,p_claim_token:null,p_release:5,p_source_revision:6,p_source_release:3});
     return proof?proof(state):{data:{state:'uncertain'},error:null};
    }
    if(name!=='site_phasmo_release_execute')throw Error(name);
    assert.equal(params.p_ticket,ticket);
    if(tail){const result=tail(params,state);if(result)return result;}
    if(params.p_step==='reserve')return {data:{release_number:5},error:null};
    if(params.p_step==='commit'){
     assert.equal(params.p_payload.elements[0].image,'journal-public://images/releases/5/'+hash+'.gif');
     state.live={visibility:'live',release_number:5};
     return {data:{ok:true,published:[{release_number:5}]},error:null};
    }
    return {data:{ok:true},error:null};
   },storage:{from(bucket){
    const files=buckets.get(bucket);assert.ok(files,bucket);
    return {download:async path=>({data:files.get(path),error:files.has(path)?null:Error('Missing')}),
     upload:async(path,body,options)=>{
      assert.equal(options.upsert,false);assert.ok(!files.has(path));
      if(path===failedPath)return {error:Error('Copie de recette interrompue')};
      files.set(path,body);return {error:null};
     },
     remove:async paths=>{events.push(['remove',paths]);for(const path of paths)files.delete(path);return {error:null};}};
   }}};
 }
 const env={SUPABASE_URL:'https://local.invalid',SUPABASE_ANON_KEY:'fixture-public',SUPABASE_SERVICE_ROLE_KEY:'fixture-service'};
 new Function('Deno','createClient',executable)({env:{get:name=>env[name]},serve:fn=>{handler=fn;}},createClient);
 const send=(origin,body,{credential=origin===admin?token.admin:token.site,method='POST'}={})=>handler(new Request('https://local.invalid/edge',{
  method,headers:{Origin:origin,Authorization:'Bearer '+credential,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
 return {send,events,buckets,hash,object};
}

test('closed cutover preserves the legacy site and refuses the dedicated editor',async()=>{
 const f=fixture({enabled:false});
 assert.equal((await f.send(site,{action:'status'})).status,200);
 assert.equal((await f.send(admin,{official:true,action:'status'})).status,403);
 assert.equal((await f.send('https://foreign.invalid',{official:true,action:'status'})).status,403);
 assert.equal((await f.send(site,{official:true,action:'status'},{credential:'invalid'})).status,401);
 assert.equal(f.events.some(([name])=>name==='site_phasmo_release_execute'),false);
});

test('active cutover refuses a stale client and mismatched origins or authority',async()=>{
 const f=fixture();
 for(const [origin,credential,status] of [[admin,'twitch-verified',403],[site,'dedicated-mfa',403],[site,'revoked',403],[site,'twitch-verified',200],[admin,'dedicated-mfa',200]])
  assert.equal((await f.send(origin,{official:true,action:'status'},{credential})).status,status);
 assert.equal((await f.send(site,{action:'status'})).status,409);
 assert.equal((await f.send(admin,{}, {method:'OPTIONS'})).headers.get('Access-Control-Allow-Origin'),admin);
});

test('dedicated publication copies verified bytes only to a disposable release bucket',async()=>{
 const f=fixture();
 const r=await f.send(admin,{official:true,action:'activate',request:randomUUID(),expected_revision:6,expected_preview_release:3,confirmation:'PUBLIER-OFFICIELLEMENT',rightsApproved:true});
 assert.equal(r.status,200);assert.deepEqual((await r.json()).published,[{release_number:5}]);
 const blob=f.buckets.get('phasmo-journal-public-assets').get('images/releases/5/'+f.hash+'.gif');
 assert.deepEqual(Buffer.from(await blob.arrayBuffer()),f.object);
 assert.deepEqual(f.events.filter(([name])=>name==='site_phasmo_release_execute').map(([,p])=>p.p_step),['reserve','commit']);
});

test('unconfirmed finalization preserves media even when the reservation still exists',async()=>{
 const f=fixture({tail:p=>p.p_step==='commit'?{data:null,error:{code:'42501',message:'Mandat révoqué'}}:null,
  proof:()=>({data:{state:'reserved_unpublished'},error:null})});
 const r=await f.send(site,{official:true,action:'activate',request:randomUUID(),expected_revision:6,expected_preview_release:3,confirmation:'PUBLIER-OFFICIELLEMENT',rightsApproved:true});
 assert.equal(r.status,503);
 assert.equal(f.buckets.get('phasmo-journal-public-assets').size,1);
 assert.deepEqual(f.events.filter(([name])=>name==='site_phasmo_release_execute').map(([,p])=>p.p_step),['reserve','commit']);
 assert.ok(f.events.some(([name])=>name==='site_phasmo_release_evidence'));
 assert.ok(!f.events.some(([name])=>name==='remove'));
});

test('committed release with lost response stays confirmed and intact after a later release becomes live',async()=>{
 const receipt={ok:true,published:[{release_number:5,source_revision:6}]};
 const f=fixture({tail:(p,state)=>{
  if(p.p_step!=='commit')return;
  state.receipt=receipt;
  state.live={visibility:'live',release_number:6};
  throw Error('Réponse au COMMIT perdue après changement de la version publique');
 },proof:state=>{
  assert.equal(state.live.release_number,6);
  return {data:{state:'confirmed',result:state.receipt},error:null};
 }});
 const r=await f.send(admin,{official:true,action:'activate',request:randomUUID(),expected_revision:6,expected_preview_release:3,confirmation:'PUBLIER-OFFICIELLEMENT',rightsApproved:true});
 assert.equal(r.status,200);assert.deepEqual((await r.json()).published,receipt.published);
 assert.equal(f.buckets.get('phasmo-journal-public-assets').size,1);
 assert.ok(!f.events.some(([name])=>name==='remove'));
 assert.deepEqual(f.events.filter(([name])=>name==='site_phasmo_release_execute').map(([,p])=>p.p_step),['reserve','commit']);
});

test('partial copy can be cleaned before COMMIT only after the exact reservation is confirmed',async()=>{
 for(const allowed of [true,false]){
  const f=fixture({secondMediaFails:true,proof:()=>allowed?
    {data:{state:'reserved_unpublished'},error:null}:{data:null,error:Error('Relevé indisponible')}});
  const r=await f.send(site,{official:true,action:'activate',request:randomUUID(),expected_revision:6,expected_preview_release:3,confirmation:'PUBLIER-OFFICIELLEMENT',rightsApproved:true});
  assert.equal(r.status,allowed?422:503);
  const actions=f.events.filter(([name])=>name==='site_phasmo_release_evidence'||name==='remove'||name==='site_phasmo_release_execute')
   .map(([name,p])=>name==='site_phasmo_release_execute'?p.p_step:name);
  assert.deepEqual(actions,allowed?['reserve','site_phasmo_release_evidence','remove','abort']:['reserve','site_phasmo_release_evidence']);
  assert.equal(f.buckets.get('phasmo-journal-public-assets').size,allowed?0:1);
 }
});
