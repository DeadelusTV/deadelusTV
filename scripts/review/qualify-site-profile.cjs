'use strict';
// Reproducible local checks. Child test processes have all real transports denied.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const base=path.resolve(__dirname,'../..');process.chdir(base);
const out=path.resolve(process.env.SITE_PROFILE_REVIEW_OUTPUT||path.join(base,'../site-profil-01ab-review-20261202'));
fs.mkdirSync(path.join(out,'results'),{recursive:true});
const results=[];
function run(name,program,args,options={}){
  const start=Date.now();
  const r=cp.spawnSync(program,args,{cwd:base,encoding:'utf8',timeout:60000,env:{...process.env,NODE_OPTIONS:''},...options});
  const result={name,command:[path.basename(program),...args],exitCode:r.status,durationMs:Date.now()-start,
    stdout:r.stdout||'',stderr:r.stderr||'',error:r.error?.message||null};
  fs.writeFileSync(path.join(out,'results',name+'.json'),JSON.stringify(result,null,2)+'\n');
  fs.writeFileSync(path.join(out,'results',name+'.txt'),result.stdout+result.stderr);
  results.push({name,exitCode:result.exitCode,durationMs:result.durationMs});
  if(result.exitCode!==0)throw Error(name+' failed: '+result.stdout+result.stderr);
  return result;
}
const scripts=JSON.parse(fs.readFileSync('package.json','utf8')).scripts;
const tests=scripts.test.replace(/^node --test /,'').split(' ');
run('suite-principale',process.execPath,['--require','./scripts/helpers/no-network.cjs','--test','--test-reporter=tap',...tests]);
run('suite-complementaire',process.execPath,['--require','./scripts/helpers/no-network.cjs','--test','--test-reporter=tap',
  'scripts/test_crew_twitch_ui.cjs','scripts/test_crew_twitch_access.cjs','scripts/test_contact_centre.cjs','scripts/test_access_center.cjs']);
const measurements=run('mesures-comparatives',process.execPath,['--require','./scripts/helpers/no-network.cjs','scripts/measure_site_auth.cjs']);
const parsed=JSON.parse(measurements.stdout);
for(const row of parsed.filter(r=>r.version==='local corrected')){
  if(row.permissionsForTenReopens!==0||row.userChecksForTenReopens!==0||row.extraPermissionsOpeningNews!==0)
    throw Error('Repeated-opening request budget exceeded');
}
fs.writeFileSync(path.join(out,'results','mesures-comparatives-data.json'),JSON.stringify(parsed,null,2)+'\n');
const inactivity=run('mesures-inactivite-01ab',process.execPath,['--require','./scripts/helpers/no-network.cjs','scripts/measure_site_auth.cjs','--inactivity']);
const idle=JSON.parse(inactivity.stdout);
const fixed=idle.rows.find(r=>r.version==='local 01AB corrected');
if(fixed.idlePermissions!==0||fixed.idleIdentity!==0||fixed.reopenPermissions!==6||fixed.permissionsForTenRepeatedSignedIn!==0||
   fixed.crewStatusChecksAfterSuspension!==1||fixed.crewRestored!==true)throw Error('01AB request budget failed');
fs.writeFileSync(path.join(out,'results','mesures-inactivite-01ab-data.json'),JSON.stringify(idle,null,2)+'\n');
run('git-diff-check','git',['diff','--check']);
const files=cp.execFileSync('git',['ls-files','--modified','--others','--exclude-standard'],{encoding:'utf8'}).trim().split(/\r?\n/);
const checked=[];
for(const file of files.filter(f=>/\.(?:c?js)$/.test(f))){
  const r=cp.spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  if(r.status!==0)throw Error('Syntax: '+file+' '+r.stderr);checked.push(file);
}
fs.writeFileSync(path.join(out,'results','syntaxe.json'),JSON.stringify({exitCode:0,files:checked},null,2)+'\n');
if(process.env.SITE_PROFILE_PYTHON)run('fichiers-statiques',process.env.SITE_PROFILE_PYTHON,['scripts/verify-static.py']);
else throw Error('Provide an existing local Python interpreter for static verification');
fs.writeFileSync(path.join(out,'results','summary.json'),JSON.stringify({results,syntaxFiles:checked.length,allPassed:true},null,2)+'\n');
console.log(JSON.stringify({allPassed:true,results,syntaxFiles:checked.length},null,2));
