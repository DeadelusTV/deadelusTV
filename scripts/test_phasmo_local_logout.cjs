'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {accountElement}=require('./helpers/account-dom.cjs');

test('la déconnexion de la rédaction Phasmo ferme seulement la session du site',async()=>{
  const nodes=new Map();
  const querySelector=selector=>{
    if(!nodes.has(selector))nodes.set(selector,accountElement());
    return nodes.get(selector);
  };
  const requests=[];
  let reloads=0,onChange;
  const auth={
    onAuthStateChange:fn=>{onChange=fn;},
    getUser:async()=>({data:{user:{id:'fixture'}}}),
    signOut:async opts=>{requests.push(opts?.scope);onChange('SIGNED_OUT');return {};},
  };
  const window={location:{reload(){reloads++;}},supabase:{createClient:()=>({auth})},
    PhasmoNewsRole:async()=>({role:null})};
  vm.runInNewContext(fs.readFileSync('public/modules/phasmophobia/editor-private.js','utf8'),
    {window,document:{querySelector},console});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(querySelector('#editor-private-account').hidden,false);
  assert.equal(querySelector('#editor-private-content').hidden,true);
  querySelector('#editor-private-logout').dispatchEvent({type:'click'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(requests,['local']);
  assert.equal(querySelector('#editor-private-account').hidden,true);
  assert.equal(reloads,1);
});
