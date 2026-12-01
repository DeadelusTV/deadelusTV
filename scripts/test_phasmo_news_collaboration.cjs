const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const test=require('node:test');
const directory='public/modules/phasmophobia/';
const source=fs.readFileSync(directory+'news-publication.js','utf8');
const window={};
vm.runInNewContext(source,{window,URL});
const id='22222222-2222-4222-8222-222222222222';
const revision='2026-11-30T12:00:00.123456+00:00';
const storage={from:()=>({})};
const stage=process.env.ADM03_EXPECTED_STAGE||source.match(/const STAGE='(\w+)'/)[1];

test('Twitch Admin with both rights keeps Admin News and the old server stays usable until installation',async()=>{
 const direct={select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{enabled:true}})};
 const old=await window.PhasmoNewsRole({rpc:async()=>({error:{code:'PGRST202'}}),from:()=>direct},id);
 assert.equal(old.role,'admin');
 assert.equal(old.revisions,false);
 const live=await window.PhasmoNewsRole({rpc:async()=>({data:'editor'}),from:()=>assert.fail('Unneeded fallback')},id);
 assert.equal(live.role,'editor');
 assert.equal(live.revisions,true);
 await assert.rejects(window.PhasmoNewsRole({rpc:async()=>({error:new Error('Network failed')})},id),/Network failed/);
});

test('updated clients keep the exact article revision and channel, with no silent retry after a lost reply',async()=>{
 const calls=[];
 const client={storage,rpc:async(name,details)=>{
  calls.push({name,details});
  if(calls.length===1)throw new Error('Unconfirmed network result');
  if(calls.length===2)return {error:new Error('Stale revision')};
  return {data:{id,deleted:true}};
 },from:()=>assert.fail('Direct write after the switch')};
 const publication=window.PhasmoNewsPublication(client,id,{revisions:true});
 await assert.rejects(publication.unpublish(id,revision),/Unconfirmed/);
 await assert.rejects(publication.unpublish(id,revision),/Stale/);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),{name:'phasmo_news_twitch_change',details:{
  p_action:'unpublish',p_stage:stage,p_id:id,p_revision:revision,
 }});
 assert.equal(calls[1].details.p_revision,revision);
 await assert.rejects(publication.unpublish(id,null),/Relisez/);
 assert.equal(calls.length,2);
 assert.equal((await publication.remove(id,revision)).deleted,true);
});

test('an unrelated response cannot advance an open draft',async()=>{
 const pub=window.PhasmoNewsPublication({storage,rpc:async()=>({data:{id,status:'published',updated_at:revision}})},id,{revisions:true});
 await assert.rejects(pub.unpublish(id,revision),/Résultat non confirmé/);
 const editor=fs.readFileSync(directory+'editor-native.js','utf8');
 assert.match(editor,/d\.publishedRevision===item\.updated_at/);
 assert.match(editor,/Ouvrir cette version dans un autre brouillon/);
});
