'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const revisions={'site-auth.js':'parcours-twitch-direct-1','news-access.js':'supabase-vps-1'};
test('all account and News entry points use the current revision of their script',()=>{
  const index=fs.readFileSync('public/index.html','utf8');
  const admin=fs.readFileSync('public/admin/access-center.html','utf8');
  const references=[...index.matchAll(/src="([^"]*(?:site-auth|news-access)\.js[^\"]*)"/g),...admin.matchAll(/src="([^"]*site-auth\.js[^\"]*)"/g)].map(m=>m[1]);
  assert.equal(references.length,3);
  for(const reference of references){
    const url=new URL(reference,'https://review.invalid/');
    assert.equal(url.searchParams.get('rev'),revisions[url.pathname.split('/').at(-1)]);
  }
});
