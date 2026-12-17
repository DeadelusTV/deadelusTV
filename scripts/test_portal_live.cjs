'use strict';const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../public/modules/dcg/portal-live.js'),'utf8'),tick=()=>new Promise(r=>setImmediate(r));
const spaces=[{id:'A',broadcasterId:'11001'},{id:'B',broadcasterId:'22002'}];
function setup(read,clock=Date){const events=()=>{const listeners=new Map();return{listeners,addEventListener(k,f){listeners.set(k,f);},removeEventListener(k){listeners.delete(k);},emit(k){listeners.get(k)?.();}};};const document={hidden:false,...events()},window={...events(),setTimeout,clearTimeout,setInterval(fn){this.interval=fn;return 1;},clearInterval(){this.interval=null;}};const host={isConnected:true,nodes:spaces.map(s=>({dataset:{portalLive:s.broadcasterId},hidden:true})),querySelectorAll(){return this.nodes;}};let current=true;const context={window,document,Date:clock,AbortController,Map,Set,Promise,fetch(){throw Error('Historical fetch forbidden');}};vm.runInNewContext(source,context);const widget=window.DCGPortalLive.mount(host,{userId:'viewer',spaces,read,isCurrent:()=>current});return{window,document,host,widget,leave(){current=false;}};}
const response=(space,online)=>({dcg_id:space.id,broadcaster_id:space.broadcasterId,online});
test('each badge uses its own DCG and verified broadcaster',async()=>{const seen=[],s=setup(async space=>{seen.push(space.id);return response(space,space.id==='B');});try{await tick();assert.deepEqual(s.host.nodes.map(n=>n.hidden),[true,false]);assert.deepEqual(seen,['A','B']);}finally{s.widget.destroy();}});
test('foreign or unavailable status cannot light a badge or trigger a central fallback',async()=>{const s=setup(async space=>space.id==='A'?response(space,true):{dcg_id:'A',broadcaster_id:'11001',online:true});try{await tick();assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,true]);}finally{s.widget.destroy();}});
test('temporary failure of one DCG does not clear another confirmed status',async()=>{const s=setup(async space=>{if(space.id==='B')throw Error('temporary');return response(space,true);});try{await tick();assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,true]);}finally{s.widget.destroy();}});
test('new DOM receives current status without another request',async()=>{let reads=0;const s=setup(async space=>{reads++;return response(space,true);});try{await tick();s.host.nodes=s.host.nodes.map(n=>({dataset:n.dataset,hidden:true}));s.widget.sync();assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,false]);assert.equal(reads,2);}finally{s.widget.destroy();}});
test('destroy and context exit refuse late positive responses and remove timers',async()=>{const resolvers=[],s=setup(space=>new Promise(r=>resolvers.push(()=>r(response(space,true)))));s.widget.destroy();resolvers.forEach(r=>r());await tick();assert.deepEqual(s.host.nodes.map(n=>n.hidden),[true,true]);assert.equal(s.window.interval,null);assert.equal(s.window.listeners.size,0);assert.equal(s.document.listeners.size,0);});
test('hidden tab clears badges and visibility resumes per-DCG polling',async()=>{let reads=0;const s=setup(async space=>{reads++;return response(space,true);});try{await tick();s.document.hidden=true;s.document.emit('visibilitychange');assert.deepEqual(s.host.nodes.map(n=>n.hidden),[true,true]);await s.widget.refresh();assert.equal(reads,2);s.document.hidden=false;s.document.emit('visibilitychange');await tick();assert.equal(reads,4);assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,false]);s.leave();s.window.emit('focus');assert.equal(s.window.interval,null);}finally{s.widget.destroy();}});

function visibility(s,hidden){
  s.document.hidden=hidden;
  s.document.emit('visibilitychange');
}

test('returning to a tab restores only unexpired live observations, before the next response',async()=>{
  let now=Date.parse('2026-12-17T20:51:09Z'),reads=0,release;
  const wait=new Promise(resolve=>{release=resolve;});
  const s=setup(async space=>{
    if(++reads>2){await wait;return response(space,false);}
    const checked=now-(space.id==='A'?119500:15000);
    return {...response(space,true),checked_at:new Date(checked).toISOString()};
  },{now:()=>now,parse:Date.parse});
  try{
    await tick();
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,false]);
    visibility(s,true);
    now+=1000;
    visibility(s,false);
    s.window.emit('focus');
    assert.equal(reads,4);
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[true,false]);
    release();await tick();
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[true,true]);
  }finally{release();s.widget.destroy();}
});

test('returning after a long absence cannot revive a previous live or a cancelled response',async()=>{
  let now=Date.parse('2026-12-17T20:51:09Z'),round=0;
  const pending=[];
  const s=setup(space=>{
    if(!round)return {...response(space,true),checked_at:new Date(now).toISOString()};
    return new Promise(resolve=>pending.push({space,resolve}));
  },{now:()=>now,parse:Date.parse});
  try{
    await tick();round++;
    void s.widget.refresh();
    visibility(s,true);
    now+=121000;
    visibility(s,false);
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[true,true]);
    assert.equal(pending.length,4);
    for(const {space,resolve} of pending.slice(2))resolve(response(space,false));
    await tick();
    for(const {space,resolve} of pending.slice(0,2))resolve(response(space,true));
    await tick();
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[true,true]);
  }finally{s.widget.destroy();}
});

test('a negative, failed, unknown or mismatched refresh removes the previous confirmation',async()=>{
  for(const answer of [()=>{throw Error('offline');},space=>response(space,null),space=>response(space,false),
    space=>({...response(space,true),checked_at:'invalid'}),space=>({...response(space,true),dcg_id:'foreign'}),space=>({...response(space,true),broadcaster_id:'12345'})]){
    let returning=false;
    const s=setup(async space=>returning&&space.id==='A'?answer(space):response(space,true));
    try{
      await tick();visibility(s,true);returning=true;visibility(s,false);
      assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,false]);
      await tick();
      assert.deepEqual(s.host.nodes.map(n=>n.hidden),[true,false]);
    }finally{s.widget.destroy();}
  }
});

test('a timed-out DCG loses its badge without affecting a live peer or accepting a late answer',async()=>{
  let timeout,release,slow=false;
  const wait=new Promise(resolve=>{release=resolve;});
  const s=setup(async space=>{
    if(slow&&space.id==='B')await wait;
    return {...response(space,true),checked_at:new Date().toISOString()};
  });
  try{
    await tick();
    s.window.setTimeout=(fn,ms)=>{
      if(ms===8000){timeout=fn;return;}
      return setTimeout(fn,ms);
    };
    slow=true;
    visibility(s,true);visibility(s,false);await tick();
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,false]);
    timeout();
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,true]);
    release();await tick();
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,true]);
    slow=false;await s.widget.refresh();
    assert.deepEqual(s.host.nodes.map(n=>n.hidden),[false,false]);
  }finally{release();s.widget.destroy();}
});
