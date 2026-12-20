import assert from 'node:assert/strict';
import test from 'node:test';
import {deploy,getBundle} from './deploy-crew-admin-roles.mjs';
const sha='a'.repeat(40);
const reader=(commit,name)=>name+' '+commit;
const env={GITHUB_REPOSITORY:'DeadelusTV/deadelusTV',GITHUB_REF:'refs/heads/main',GITHUB_SHA:sha,
 GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',APPROVED_COMMIT:sha,
 RELEASE_OPERATION:'deploy',EXPECTED_VERSION:'5',APPROVED_BUNDLE:getBundle(sha,reader).sha256,SUPABASE_CREW_ACCESS_TOKEN:'FICTION'};
const response=(version=5)=>JSON.stringify({id:'function-fixture',slug:'crew-twitch-access',status:'ACTIVE',verify_jwt:false,version});
test('only an approved first manual run can send a bundle',async()=>{
 for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{APPROVED_BUNDLE:'wrong'},{GITHUB_REF:'refs/heads/another'}])
  await assert.rejects(deploy({...env,...patch},{reader,send:()=>assert.fail('Unexpected HTTP request')}),/Aucun envoi/);
});
test('a bad active version stops before upload',async()=>{
 await assert.rejects(deploy(env,{reader,send:async(url,{method})=>{
  assert.equal(method,'GET');return {status:200,text:response(7)};
 }}),/Aucun envoi/);
});
test('the manual job sends both pinned files once and reports a lost reply as unconfirmed',async()=>{
 for(const fail of [false,true]){
  let writes=0;
  const running=deploy(env,{reader,send:async(url,config)=>{
   assert.match(url,/projects\/qonkgfbxmtmmwdjzyxuf\/functions/);
   if(config.method==='GET')return {status:200,text:response()};
   writes++;
   const bundle=config.body.toString();
   assert.match(bundle,/filename="index.ts"/);assert.match(bundle,/filename="core.js"/);
   assert.match(bundle,/"verify_jwt":false/);
   if(fail)throw Error('Network failed');
   return {status:201,text:response(6)};
  }});
  if(fail)await assert.rejects(running,/non confirmé/);
  else assert.equal((await running).version,6);
  assert.equal(writes,1);
 }
});
