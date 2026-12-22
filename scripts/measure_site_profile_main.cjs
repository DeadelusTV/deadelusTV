'use strict';
const cp=require('node:child_process');
const {fixture,tick}=require('./helpers/site-auth-fixture.cjs');
const before=file=>cp.execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'});
(async()=>{
  const rows=[];
  for(const [profile,rights] of [['viewer',{}],['News + Carnet + Crew',{phasmo_news_editors:true,phasmo_journal_editors:true,crew:'admin'}]]){
    for(const version of ['main before port','SITE-PROFIL-02 local']){
      const sources=version==='main before port'?{authSource:before('public/assets/site-auth.js'),newsSource:before('public/modules/phasmophobia/news-access.js')}:{};
      const p=fixture({...sources,rights});
      const users=()=>p.calls.filter(c=>c.name==='user').length;
      try{
        await p.api.refresh();await tick();const initialPermissions=p.permissionsCount(),initialIdentity=users();
        for(let i=0;i<10;i++){p.click();await tick();p.click();}
        const tenReopensPermissions=p.permissionsCount()-initialPermissions,tenReopensIdentity=users()-initialIdentity;
        const newsBefore=p.permissionsCount(),newsIdentityBefore=users();p.openNews();await tick();
        const newsExtraPermissions=p.permissionsCount()-newsBefore,newsExtraIdentity=users()-newsIdentityBefore;
        p.openNews(false);await tick();const idleBefore=p.permissionsCount(),idleIdentityBefore=users();await p.advance(600000);
        const idlePermissions=p.permissionsCount()-idleBefore,idleIdentity=users()-idleIdentityBefore;
        const signInBefore=p.permissionsCount(),signInIdentityBefore=users();for(let i=0;i<10;i++)p.signedIn();await p.advance(0);
        rows.push({profile,version,initialPermissions,initialIdentity,tenReopensPermissions,tenReopensIdentity,newsExtraPermissions,newsExtraIdentity,
          idleMinutes:10,idlePermissions,idleIdentity,repeatedSignedInPermissions:p.permissionsCount()-signInBefore,repeatedSignedInIdentity:users()-signInIdentityBefore});
      }finally{p.close();}
    }
  }
  console.log(JSON.stringify({base:cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),rows},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
