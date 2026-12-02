'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const base=path.resolve(__dirname,'../..');process.chdir(base);
const out=path.resolve(process.env.SITE_PROFILE_REVIEW_OUTPUT||path.join(base,'../site-profil-02-review-20261202'));
fs.mkdirSync(path.join(out,'results'),{recursive:true});
const runs=[];
function run(name,program,args){
  const started=Date.now(),r=cp.spawnSync(program,args,{cwd:base,encoding:'utf8',timeout:60000,env:{...process.env,NODE_OPTIONS:''}});
  const result={name,command:[path.basename(program),...args],exitCode:r.status,durationMs:Date.now()-started,stdout:r.stdout||'',stderr:r.stderr||'',error:r.error?.message||null};
  fs.writeFileSync(path.join(out,'results',name+'.json'),JSON.stringify(result,null,2)+'\n');
  fs.writeFileSync(path.join(out,'results',name+'.txt'),result.stdout+result.stderr);
  runs.push({name,exitCode:result.exitCode});if(r.status!==0)throw Error(name+' failed: '+result.stdout+result.stderr);return result;
}
const tests=['scripts/test_site_profile_main.cjs','scripts/test_site_profile_main_scope.cjs',
  'scripts/test_journal_account_access.cjs','scripts/test_crew_twitch_ui.cjs','scripts/test_crew_twitch_access.cjs',
  'scripts/test_frontend_consent.cjs','scripts/test_twitch_floating.cjs','scripts/test_phasmo_news_collaboration.cjs'];
run('tests-main',process.execPath,['--require','./scripts/helpers/no-network.cjs','--test','--test-reporter=tap',...tests]);
const measurement=run('mesures-main',process.execPath,['--require','./scripts/helpers/no-network.cjs','scripts/measure_site_profile_main.cjs']);
const measured=JSON.parse(measurement.stdout);
for(const row of measured.rows.filter(r=>r.version==='SITE-PROFIL-02 local')){
  for(const name of ['tenReopensPermissions','tenReopensIdentity','newsExtraPermissions','newsExtraIdentity','idlePermissions','idleIdentity','repeatedSignedInPermissions','repeatedSignedInIdentity'])
    if(row[name]!==0)throw Error('Request budget: '+name);
}
fs.writeFileSync(path.join(out,'results/mesures-main-data.json'),JSON.stringify(measured,null,2)+'\n');
run('git-diff-check','git',['diff','--check']);
const changed=cp.execFileSync('git',['ls-files','--modified','--others','--exclude-standard'],{encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean);
const syntax=[];for(const file of changed.filter(f=>/\.(?:c?js)$/.test(f))){
  const result=cp.spawnSync(process.execPath,['--check',file],{encoding:'utf8'});if(result.status!==0)throw Error('Syntax: '+file+' '+result.stderr);syntax.push(file);
}
fs.writeFileSync(path.join(out,'results/syntaxe.json'),JSON.stringify({exitCode:0,files:syntax},null,2)+'\n');
if(!process.env.SITE_PROFILE_PYTHON)throw Error('Existing local Python interpreter required');
run('fichiers-statiques',process.env.SITE_PROFILE_PYTHON,['scripts/verify-static.py']);
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const oldRoot=path.resolve(base,'../site-profil-01'),oldGit=args=>cp.execFileSync('git',['-C',oldRoot,...args],{encoding:'utf8'});
const before=JSON.parse(fs.readFileSync(path.join(out,'preservation-01ab-before.json'),'utf8'));
const oldFiles=oldGit(['ls-files','--cached','--others','--exclude-standard','-z']).split('\0').filter(Boolean).sort();
const after={head:oldGit(['rev-parse','HEAD']).trim(),branch:oldGit(['branch','--show-current']).trim(),status:oldGit(['status','--porcelain=v1']),
  files:oldFiles.map(file=>({path:file,sha256:hash(fs.readFileSync(path.join(oldRoot,file)))}))};
if(JSON.stringify(before)!==JSON.stringify(after))throw Error('SITE-PROFIL-01AB preservation failed');
const preservation={preserved:true,files:before.files.length,head:before.head,branch:before.branch,statusUnchanged:true,
  treeDigestBefore:hash(JSON.stringify(before.files)),treeDigestAfter:hash(JSON.stringify(after.files))};
fs.writeFileSync(path.join(out,'results/preservation-01ab.json'),JSON.stringify(preservation,null,2)+'\n');
const versions={node:process.version,jsdom:require('jsdom/package.json').version};
fs.writeFileSync(path.join(out,'results/summary.json'),JSON.stringify({allPassed:true,runs,syntaxFiles:syntax.length,versions,preservation},null,2)+'\n');
console.log(JSON.stringify({allPassed:true,runs,syntaxFiles:syntax.length,versions,preserved01ABFiles:before.files.length},null,2));
