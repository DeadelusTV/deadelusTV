'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const revision='site-profil-01ab-20261202-2';
test('all account and News entry points use the same new script revision',()=>{
  const index=fs.readFileSync('public/index.html','utf8');
  const admin=fs.readFileSync('public/admin/access-center.html','utf8');
  const references=[...index.matchAll(/src="([^"]*(?:site-auth|news-access)\.js[^\"]*)"/g),...admin.matchAll(/src="([^"]*site-auth\.js[^\"]*)"/g)].map(m=>m[1]);
  assert.equal(references.length,3);
  for(const reference of references)assert.equal(new URL(reference,'https://review.invalid/').searchParams.get('rev'),revision);
});
