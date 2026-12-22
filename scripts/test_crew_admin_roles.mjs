import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import test from 'node:test';
import { createHandler } from '../supabase/functions/crew-twitch-access/core.js';

const crew='https://qonkgfbxmtmmwdjzyxuf.supabase.co';
const admin='https://dcg-admin-test.yekelle-boulet.workers.dev';
const target='20000000-0000-4000-8000-000000000001';
const actor='20000000-0000-4000-8000-000000000002';
const session='20000000-0000-4000-8000-000000000003';
const requestId='20000000-0000-4000-8000-000000000004';
const version='a'.repeat(32),secret='b'.repeat(64);
const environment={SUPABASE_URL:crew,SUPABASE_SERVICE_ROLE_KEY:'FICTION_CREW',CREW_ADMIN_ROLES_ENABLED:'true',CREW_ADMIN_ROLES_SECRET:secret};
const lookup={action:'lookup',target};
const set={action:'set',target,version,request_id:requestId,role:null,actor:'forged',session:'forged'};
function req(command=lookup,{origin=admin,issuedAt=Date.now(),key=secret,modify=body=>body}={}){
 const body=JSON.stringify({command,actor,session,issuedAt});
 return new Request(crew+'/functions/v1/crew-twitch-access',{method:'POST',headers:{origin,'content-type':'application/json',
  'X-Crew-Admin-Signature':createHmac('sha256',key).update(body).digest('hex')},body:modify(body)});
}

test('a disabled, wrong, or unsigned route never reaches Crew rules',async()=>{
 for(const [request,env,status] of [
   [req(),{...environment,CREW_ADMIN_ROLES_ENABLED:'false'},503],
   [req(),{...environment,SUPABASE_URL:'https://other.invalid'},503],
   [req(lookup,{origin:'https://other.invalid'}),environment,403],
   [req({...lookup,action:'session'}),environment,400],
   [req({...set,role:'owner'}),environment,400],
   [req(lookup,{key:'c'.repeat(64)}),environment,401],
   [req(lookup,{modify:body=>body.replace('lookup','set')}),environment,401],
   [req(lookup,{issuedAt:Date.now()-20000}),environment,403],
 ]){
   assert.equal((await createHandler(env,()=>assert.fail('Unexpected upstream request'))(request)).status,status);
 }
});

test('a signed command relays only the fixed Crew operation with actor and session bound',async()=>{
 const handler=createHandler(environment,async(url,options)=>{
  assert.equal(options.redirect,'error');
  assert.equal(url,crew+'/rest/v1/rpc/crew_admin_role_command');
  assert.equal(options.headers.Authorization,'Bearer FICTION_CREW');
  assert.deepEqual(JSON.parse(options.body),{p_actor:actor,p_session:session,p_target:target,p_action:'set',p_role:null,p_version:version,p_request:requestId});
  return Response.json({target,actor,linked:true,protected:false,role:null,version,internal:'discarded'});
 });
 const result=await handler(req(set));
 assert.equal(result.status,200);
 assert.equal(result.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(await result.json(),{target,actor,role:null,linked:true,protected:false,version});
});
