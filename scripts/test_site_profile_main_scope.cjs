'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const {fixture}=require('./helpers/site-auth-fixture.cjs');
const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const baseline=p=>cp.execFileSync('git',['show','HEAD:'+p],{encoding:'utf8'}).replace(/\r\n/g,'\n');
const revision='site-profil-02-20261202-1';
test('main HTML differs only in the two script revisions',()=>{
  const html=read('public/index.html');
  const references=[...html.matchAll(/src="([^"]*(?:site-auth|news-access)\.js[^\"]*)"/g)].map(m=>m[1]);
  assert.equal(references.length,2);
  for(const reference of references)assert.equal(new URL(reference,'https://review.invalid/').searchParams.get('rev'),revision);
  const strip=s=>s.replace(/((?:site-auth|news-access)\.js)(?:\?[^"\s]*)?/g,'$1');
  assert.equal(strip(html),strip(baseline('public/index.html')));
});
test('only the three authorized public files change; native CSS and server controls remain intact',()=>{
  const changed=cp.execFileSync('git',['diff','--name-only','HEAD'],{encoding:'utf8'}).trim().split(/\r?\n/).filter(f=>!f.startsWith('scripts/')).sort();
  assert.deepEqual(changed,['public/assets/site-auth.js','public/index.html','public/modules/phasmophobia/news-access.js']);
  assert.equal(read('public/assets/site-auth.css'),baseline('public/assets/site-auth.css'));
  for(const file of ['public/modules/crewmongus/crew-app.js','supabase/functions/crew-twitch-access/core.js','public/modules/phasmophobia/news-publication.js'])
    assert.equal(read(file),baseline(file));
});
test('the port contains no development-only account features',()=>{
  const auth=read('public/assets/site-auth.js');
  assert.doesNotMatch(auth,/dcg|contact|TCGSupport|paintAccountAvatar|has-account-avatar|tcg_is_admin/i);
  assert.equal(fs.existsSync('public/admin/access-center.html'),false);
  assert.equal(fs.existsSync('public/modules/dcg'),false);
});
test('main Twitch sign-in behavior and pinned SDK are preserved',()=>{
  const current=read('public/assets/site-auth.js'),old=baseline('public/assets/site-auth.js');
  const signIn=s=>s.slice(s.indexOf('  async function signIn()'),s.indexOf('  async function signOut()'));
  assert.equal(signIn(current),signIn(old));
  assert.match(current,/@supabase\/supabase-js@2\.76\.1/);
});
test('main auth-change payload remains compatible and no avatar is introduced',async()=>{
  const p=fixture();try{
    await p.api.refresh();
    const event=p.events.find(e=>e.name==='deadelustv:auth-change');
    assert.deepEqual(Object.keys(event.detail),['authenticated']);assert.equal(event.detail.authenticated,true);
    assert.equal(p.$('site-account-toggle').querySelector('img'),null);
    assert.equal(p.$('site-account-toggle').querySelector('span').textContent.trim(),'Compte');
  }finally{p.close();}
});
test('Crew OAuth callback leaves the main provider lazy and does not consume its code',async()=>{
  const p=fixture({stored:true,search:'?crew_auth=1&code=FICTION_CREW_CALLBACK'});try{
    assert.equal(p.created,0);await p.api.getClient();assert.equal(p.clientOptions.auth.detectSessionInUrl,false);
    assert.equal(p.permissionsCount(),0);
  }finally{p.close();}
});
