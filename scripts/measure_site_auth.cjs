'use strict';
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {fixture,tick}=require('./helpers/site-auth-fixture.cjs');
const readRef=(ref,path)=>execFileSync('git',['show',ref+':'+path],{encoding:'utf8'});
(async()=>{
  if(process.argv.includes('--inactivity')){
    const previous=path.resolve(process.env.SITE_PROFILE_PREVIOUS_REVIEW||'../site-profil-01-review-20261202/archive');
    const sources={authSource:fs.readFileSync(path.join(previous,'files/public/assets/site-auth.js'),'utf8'),
      newsSource:fs.readFileSync(path.join(previous,'files/public/modules/phasmophobia/news-access.js'),'utf8')};
    const manifest=JSON.parse(fs.readFileSync(path.join(previous,'REVIEW_MANIFEST.json'),'utf8'));
    const sourceHash=crypto.createHash('sha256').update(sources.authSource).digest('hex');
    if(manifest.sources.find(s=>s.path==='public/assets/site-auth.js')?.archivedSha256!==sourceHash)throw Error('Previous review source hash mismatch');
    const rows=[];
    for(const [version,code] of [['previous independently reviewed archive',sources],['local 01AB corrected',{}]]){
      const p=fixture({...code,rights:{phasmo_news_editors:true,phasmo_journal_editors:true,crew:'admin',admin:true}});
      try{
        await p.api.refresh();const permissions=p.permissionsCount(),users=p.calls.filter(c=>c.name==='user').length;
        await p.advance(600000);
        const idlePermissions=p.permissionsCount()-permissions,idleIdentity=p.calls.filter(c=>c.name==='user').length-users;
        const before=p.permissionsCount();p.click();await tick();
        const reopenPermissions=p.permissionsCount()-before;p.click();
        const beforeEvent=p.permissionsCount();for(let i=0;i<10;i++)p.signedIn();await p.advance(0);
        rows.push({version,minutesClosed:10,idlePermissions,idleIdentity,reopenPermissions,
          permissionsForTenRepeatedSignedIn:p.permissionsCount()-beforeEvent});
      }finally{p.close();}
      const crew=fixture({...code,rights:{crew:'helper',crewTTL:1000}});
      try{
        await crew.api.refresh();crew.jump(2000);const before=crew.calls.filter(c=>c.name==='crew:status').length;
        await crew.api.ensureDisplayPermissions();
        Object.assign(rows[rows.length-1],{crewStatusChecksAfterSuspension:crew.calls.filter(c=>c.name==='crew:status').length-before,
          crewRestored:!crew.$('site-account-crew-link').hidden});
      }finally{crew.close();}
    }
    console.log(JSON.stringify({previousSourceSha256:sourceHash,rows},null,2));return;
  }
  const results=[];
  for(const [profile,rights] of [['viewer',{}],['cumulative permissions',{phasmo_news_editors:true,phasmo_journal_editors:true,crew:'admin',admin:true}]]){
  for(const ref of ['c8cfcdf9ae2bb6a034c49bd29aa3e874339bf9c4','9b0022ad1c8f64a5fe7f4110eebcf09b2da30489',null]){
    const sources=ref?{authSource:readRef(ref,'public/assets/site-auth.js'),newsSource:readRef(ref,'public/modules/phasmophobia/news-access.js')}:{};
    const p=fixture({...sources,rights});
    try{
      await p.api.refresh();await tick();
      const initial=p.permissionsCount(),users=p.calls.filter(c=>c.name==='user').length;
      for(let i=0;i<10;i++){p.click();await tick();p.click();}
      await tick();
      const reopens=p.permissionsCount()-initial,userReopens=p.calls.filter(c=>c.name==='user').length-users;
      const beforeNews=p.permissionsCount(),beforeUser=p.calls.filter(c=>c.name==='user').length;
      p.openNews();await tick();
      results.push({profile,version:ref||'local corrected',initialPermissions:initial,permissionsForTenReopens:reopens,userChecksForTenReopens:userReopens,
        extraPermissionsOpeningNews:p.permissionsCount()-beforeNews,extraUserChecksOpeningNews:p.calls.filter(c=>c.name==='user').length-beforeUser});
    }finally{p.close();}
  }
  }
  console.log(JSON.stringify(results,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
