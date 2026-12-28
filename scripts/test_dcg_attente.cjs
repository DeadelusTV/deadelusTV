const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {JSDOM} = require('jsdom');
const {runInNewContext} = require('node:vm');

const read = path => readFileSync('public/'+path,'utf8');
const turn = () => new Promise(resolve=>setImmediate(resolve));
const base = {scope:'preview',is_open:false,server_ms:1800000000000,reveal_ms:null};
async function preview(t, state = base, host = 'deadelustv.pages.dev') {
  const {window} = new JSDOM(read('dcg-attente.html'),{pretendToBeVisual:true});
  t.after(()=>window.close());
  const {document}=window;
  const timers = new Map(), redirects=[], calls=[];
  let now=0, id=0, response=state;
  const setTimeout = (fn, delay) => {timers.set(++id,{fn,at:now+delay});return id;};
  const advance = async ms => {
    now+=ms;
    for(const [key,timer] of [...timers]) if(timer.at<=now && timers.delete(key))timer.fn();
    await turn();
  };
  const fetch = async (url,options)=>{
    calls.push({url,options});
    if(response instanceof Error)throw response;
    return {ok:true,json:async()=>response};
  };
  runInNewContext(read('assets/dcg-attente.js'),{
    document,window,AbortController,performance:{now:()=>now},setTimeout,clearTimeout:key=>timers.delete(key),
    fetch,location:{hostname:host,replace:url=>redirects.push(url)}
  });
  await turn();
  return {get:q=>document.querySelector(q),advance,calls,redirects,window,send:row=>{response=row;}};
}
test('Aucune session ni initialisation du jeu, même sans date',async t=>{
  const f=await preview(t);
  assert.equal(f.get('#motion'),null);
  assert.equal(f.get('#live').textContent,'');
  assert.equal(f.get('#zero').hidden,true);
  assert.equal(f.get('#countdown').hidden,true);
  assert.equal(f.get('#twitch').href,'https://www.twitch.tv/deadelustv');
  assert.equal(f.get('#twitch span').textContent,'Retrouve Deadelus sur Twitch');
  assert.match(f.get('#message').textContent,/viens passer un moment avec nous sur Twitch/);
  assert.equal(f.get('script[src*="modules/dcg"],iframe'),null);
  assert.equal(f.calls[0].options.credentials,'omit');
  assert.equal(f.calls[0].options.cache,'no-store');
  assert.deepEqual(f.redirects,[]);
  assert.doesNotMatch(read('index.html'),/dcg-attente/);
});
function checkZero(f) {
  assert.equal(f.get('#countdown').hidden,false);
  assert.equal(f.get('#zero').hidden,false);
  assert.equal(f.get('#zero').textContent,'00:00');
  assert.equal(f.get('.numbers').hidden,true);
  assert.equal(f.get('.date').hidden,true);
  assert.equal(f.get('#message').hidden,true);
  assert.equal(f.get('#live').textContent,'Retrouve l’ouverture officielle en live !');
  assert.equal(f.get('#twitch').href,'https://www.twitch.tv/deadelustv');
  assert.deepEqual(f.redirects,[]);
}
test('Le décompte reste à 00:00 sans ouvrir le portail et peut repartir sur une nouvelle date',async t=>{
  const f=await preview(t,{...base,reveal_ms:base.server_ms+2000});
  assert.match(f.get('#message').textContent,/viens passer un moment avec nous sur Twitch/);
  assert.equal(f.get('#countdown').hidden,false);
  assert.equal(f.get('#zero').hidden,true);
  assert.equal(f.get('#live').textContent,'');
  assert.equal(f.get('.numbers div:last-child strong').textContent,'02');
  await f.advance(1000);
  assert.equal(f.get('.numbers div:last-child strong').textContent,'01');
  await f.advance(1000);
  checkZero(f);
  f.send({...base,reveal_ms:base.server_ms-1});
  await f.advance(3000);
  checkZero(f);
  f.send({...base,reveal_ms:base.server_ms+86461000});
  await f.advance(5000);
  assert.equal(f.get('#countdown').hidden,false);
  assert.equal(f.get('#zero').hidden,true);
  assert.equal(f.get('.numbers').hidden,false);
  assert.equal(f.get('.date').hidden,false);
  assert.equal(f.get('#message').hidden,false);
  assert.equal(f.get('#live').textContent,'');
  assert.equal(f.get('strong').textContent,'01');
  f.send(base);await f.advance(5000);
  assert.equal(f.get('#countdown').hidden,true);
  assert.equal(f.get('#live').textContent,'');
  assert.deepEqual(f.redirects,[]);
});
test('Une arrivée après la date attend le feu vert, même après une erreur de lecture',async t=>{
  const past={...base,reveal_ms:base.server_ms-60000};
  const f=await preview(t,past);
  checkZero(f);
  f.send(Error('offline'));
  await f.advance(5000);
  checkZero(f);
  f.send({...past,is_open:true});
  await f.advance(10000);
  assert.deepEqual(f.redirects,['/#tcg']);
});
test('Retirer la date après zéro rétablit le texte initial sans compteur',async t=>{
  const f=await preview(t,{...base,reveal_ms:base.server_ms});
  checkZero(f);
  f.send(base);
  await f.advance(5000);
  assert.equal(f.get('#countdown').hidden,true);
  assert.equal(f.get('#zero').hidden,true);
  assert.equal(f.get('#live').textContent,'');
  assert.equal(f.get('#message').hidden,false);
  assert.equal(f.get('#phase').textContent,'Ouverture prochaine');
  assert.deepEqual(f.redirects,[]);
});
test('Seule une réponse explicite valide ouvre le portail, même avant la date',async t=>{
  const f=await preview(t);
  for(const row of [Error('offline'),null,{...base,is_open:'true'},{...base,is_open:true,scope:'other'},
      {...base,is_open:true,server_ms:null},{...base,is_open:true,reveal_ms:'bad'}]){
    f.send(row);await f.advance(10000);
    assert.deepEqual(f.redirects,[]);
  }
  f.send({...base,is_open:true,reveal_ms:base.server_ms+12000});await f.advance(10000);
  assert.deepEqual(f.redirects,['/#tcg']);
});
test('L’aperçu ne pilote aucune ouverture sur un domaine officiel',async t=>{
  const f=await preview(t,{...base,is_open:true},'www.deadelustv.com');
  await f.advance(5000);
  assert.deepEqual(f.calls,[]);
  assert.deepEqual(f.redirects,[]);
});
test('La suspension de l’onglet arrête les lectures et le retour vérifie le dernier état',async t=>{
  const f=await preview(t);
  const d=f.window.document;
  const visibility=hidden=>{
    Object.defineProperty(d,'hidden',{value:hidden,configurable:true});
    d.dispatchEvent(new f.window.Event('visibilitychange'));
  };
  visibility(true);f.send({...base,is_open:true});
  await f.advance(30000);
  assert.equal(f.calls.length,1);
  visibility(false);await turn();
  assert.deepEqual(f.redirects,['/#tcg']);
});
