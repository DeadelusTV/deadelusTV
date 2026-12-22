'use strict';
// Aucune requête réelle. Exécuter les scripts livrés sur les pages V2 avec des clients fictifs.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const {fixture}=require('./helpers/site-auth-fixture.cjs');
const root=path.resolve(__dirname,'../public');
const phasmo='modules/phasmophobia/';
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const id='22222222-2222-4222-8222-222222222222';
const revision='2026-11-30T12:00:00Z';
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('V2 : Twitch revient sur la même origine et conserve la rubrique Phasmophobia',async t=>{
  const origin='https://phasmo-v2.test.invalid';
  const p=fixture({user:null,origin});
  t.after(()=>p.close());
  p.w.history.replaceState(null,'','#phasmophobia');
  await p.api.signIn();
  const request=p.calls.find(c=>c.name==='oauth').args;
  assert.equal(request.provider,'twitch');
  assert.equal(request.options.redirectTo,origin+'/');
  assert.equal(request.options.skipBrowserRedirect,undefined);
  assert.match(request.options.scopes,/user:read:moderated_channels/);
  const saved=JSON.parse(p.w.sessionStorage.getItem('deadelustv.site.oauth-return.v1'));
  assert.equal(saved.hash,'#phasmophobia');
  assert.match(read('assets/site-auth.js'),/@supabase\/supabase-js@2\.76\.1/);
});

function page(t,file){
  const dom=new JSDOM(read(file),{url:'https://test.invalid/'+file,runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  dom.window.fetch=()=>assert.fail('Appel réseau inattendu');
  return dom.window;
}

test('V2 : le blog demande uniquement les actualités publiées en preview',async t=>{
  const w=page(t,'index.html');
  const requests=[];
  w.fetch=async url=>{
    const target=new URL(String(url),w.location.href);
    requests.push(target);
    return {ok:true,json:async()=>target.origin===w.location.origin?{schemaVersion:1,articles:[]}:[]};
  };
  w.eval(read(phasmo+'news.js'));
  await tick();
  const remote=requests.filter(u=>u.origin!==w.location.origin);
  assert.equal(remote.length,1);
  assert.equal(remote[0].pathname,'/rest/v1/phasmo_news_articles');
  assert.equal(remote[0].searchParams.get('stage'),'eq.preview');
  assert.equal(remote[0].searchParams.get('status'),'eq.published');
});

test('V2 : brouillons privés, ajout, révision, retrait et suppression restent en preview',async t=>{
  const w=page(t,phasmo+'editor-private.html');
  const calls=[];
  const client={
    auth:{onAuthStateChange(){},getUser:async()=>({data:{user:{id,user_metadata:{}}}})},
    storage:{from:()=>({})},
    async rpc(name,args){
      if(name==='phasmo_news_twitch_role')return {data:'admin'};
      assert.equal(name,'phasmo_news_twitch_change');
      assert.equal(args.p_stage,'preview');
      calls.push(args.p_action);
      return {data:{id,updated_at:revision,deleted:args.p_action==='delete',
        status:args.p_action==='publish'?'published':'unpublished'}};
    },
    from(table){
      assert.ok(['phasmo_news_drafts','phasmo_news_articles'].includes(table),table);
      const q={
        select(){return this;},order(){return this;},eq(key,value){this[key]=value;return this;},
        insert(row){if(table==='phasmo_news_articles')assert.equal(row.stage,'preview');calls.push('insert '+table);return this;},
        update(){calls.push('update '+table);return this;},delete(){calls.push('delete '+table);return this;},
        async limit(){if(table==='phasmo_news_articles')assert.equal(this.stage,'preview');calls.push('read '+table);return {data:[]};},
        async single(){return {data:{id,slug:'essai',updated_at:revision}};},
        async maybeSingle(){return {data:{id}};}
      };
      return q;
    }
  };
  w.supabase={createClient:()=>client};
  // Le traitement de texte est testé séparément dans Chrome.
  w.document.body.append=node=>{
    assert.match(node.src,/editor-native\.js/);
    w.document.getElementById('wys-editor').setAttribute('contenteditable','true');
    node.onload();
  };
  w.eval(read(phasmo+'news-publication.js'));
  w.eval(read(phasmo+'editor-private.js'));
  await tick();
  const backend=w.PhasmoDraftBackend;
  assert.ok(backend,'Authentification simulée');
  const draft={id,title:'Essai',slug:'essai',excerpt:'Résumé',publishedAt:'2026-12-20',
    doc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Fictif'}]}]}};
  await backend.save(draft);
  await backend.save(draft);
  await backend.publish(draft);
  await backend.publish({...draft,publishedId:id,publishedSlug:draft.slug,publishedRevision:revision});
  await backend.unpublish(id,revision);
  await backend.deletePublished(id,revision);
  await backend.remove(id);
  assert.deepEqual(calls,['read phasmo_news_drafts','read phasmo_news_articles',
    'insert phasmo_news_drafts','update phasmo_news_drafts','insert phasmo_news_articles',
    'publish','unpublish','delete','delete phasmo_news_drafts']);
});

test('V2 : le lecteur privé oriente les visiteurs vers le portail de la même branche',async t=>{
  const w=page(t,phasmo+'journal-editor.html');
  w.history.replaceState(null,'','?viewer=1&publication=preview');
  const status=w.document.getElementById('journal-publication-view-status');
  let session;
  let reads=0;
  w.supabase={createClient:()=>({
    auth:{getUser:async()=>session},
    from(table){
      reads++;
      assert.equal(table,'phasmo_journal_admins');
      return {select(){return this;},eq(){return this;},async maybeSingle(){return {data:{enabled:false}};}};
    }
  })};
  const source=read(phasmo+'journal-preview-publication-viewer.js');
  const run=async(user,error)=>{
    session={data:{user},error};
    w.eval(source);
    await tick();
  };
  await run(null,{name:'AuthSessionMissingError'});
  const link=status.querySelector('a');
  assert.equal(link.href,w.location.origin+'/#phasmophobia');
  assert.equal(link.target,'_blank');
  assert.match(link.rel,/noopener/);
  assert.match(status.textContent,/Twitch/);
  await run(null,{name:'AuthRetryableFetchError'});
  assert.match(status.textContent,/Impossible de vérifier/);
  assert.equal(status.querySelector('a'),null);
  await run(null,null);
  assert.equal(status.querySelector('a').href,link.href);
  assert.equal(reads,0);
  await run({id},null);
  assert.equal(reads,1);
  assert.match(status.textContent,/réservé aux administrateurs/);
  assert.equal(w.document.documentElement.classList.contains('journal-publication-ready'),false);
});

test('V2 : le carnet ne propose que la publication privée, sur accord de l’administrateur',async t=>{
  const w=page(t,phasmo+'journal-editor.html'),d=w.document;
  assert.equal(d.querySelector('script[src*="journal-official-"],#journal-simple-publish,#journal-simple-unpublish'),null);
  const button=d.querySelector('#journal-simple-controls #journal-publish-preview');
  assert.ok(button);
  assert.equal(new URL(d.getElementById('journal-published-preview-link').href).searchParams.get('publication'),'preview');
  const writes=[];
  let admin=false,confirmed=false;
  w.confirm=()=>confirmed;
  const client={
    auth:{getUser:async()=>({data:{user:{id}}})},
    from(table){
      assert.ok(['phasmo_journal_admins','phasmo_journal_preview_drafts','phasmo_journal_preview_publications'].includes(table));
      return {
        select(){return this;},
        eq(key,value){if(key==='stage')assert.equal(value,'preview');return this;},
        async maybeSingle(){return {data:table==='phasmo_journal_admins'?{enabled:admin}:{revision:3}};},
        upsert(row){writes.push([table,row.stage,row.source_revision]);return this;},
        async single(){return {data:{release_number:4,source_revision:3}};}
      };
    }
  };
  w.DEADELUSTV_AUTH={getClient:async()=>client};
  w.eval(read(phasmo+'journal-preview-publish.js'));
  w.eval(read(phasmo+'journal-editor-simplified.js'));
  button.click();await tick();
  assert.match(d.getElementById('journal-publish-status').textContent,/administrateur/);
  admin=true;button.click();await tick();
  assert.deepEqual(writes,[]);
  confirmed=true;button.click();await tick();
  assert.deepEqual(writes,[['phasmo_journal_preview_publications','preview',3]]);
});
