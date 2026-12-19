'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('le site ne publie plus la page de transition ni le lien du panneau dédié',()=>{
  for(const file of ['public/admin/dcg-auth.html','public/admin/dcg-auth.css','public/assets/dcg-admin-auth.js']){
    assert.equal(fs.existsSync(file),false,file);
  }
  for(const name of fs.readdirSync('public',{recursive:true})){
    if(!/\.(?:html?|js|mjs|css|json)$/i.test(name))continue;
    assert.doesNotMatch(fs.readFileSync('public/'+name,'utf8'),/dcg-admin-test|dcg-admin-auth\.js|dcg-auth\.html|DCGAdminBoundary|admin-auth\.html/i,name);
  }
});
test('neither account menu embeds a dedicated Admin shortcut, even hidden',()=>{
  for(const file of ['public/index.html','public/admin/access-center.html','public/assets/site-auth.js']){
    assert.doesNotMatch(fs.readFileSync(file,'utf8'),/site-account-(?:admin-login|dcg-admin-link)|admin-auth\.html|tcg_is_admin|Connexion Admin dédiée|Administration DCG/);
  }
});
