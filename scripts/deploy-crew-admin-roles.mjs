import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {sendOnce} from './deploy-phasmo-journal-release.mjs';

const slug='crew-twitch-access';
const endpoint='https://api.supabase.com/v1/projects/qonkgfbxmtmmwdjzyxuf/functions';
const rollbackCommit='3621d9a9d85ee1a3ce38039c0abc664e7e79662a';
const names=['index.ts','core.js'];
const sourcePath=name=>'supabase/functions/'+slug+'/'+name;

function readBlob(commit,name){
 const {SUPABASE_CREW_ACCESS_TOKEN:secret,...gitEnv}=process.env;
 return execFileSync('git',['--no-replace-objects','cat-file','blob',commit+':'+sourcePath(name)],
  {env:gitEnv,stdio:['ignore','pipe','ignore']}).toString('utf8');
}
export function getBundle(commit,reader=readBlob){
 const sources=names.map(name=>[name,reader(commit,name).replace(/\r\n/g,'\n')]);
 return {sources,sha256:createHash('sha256').update(JSON.stringify(sources)).digest('hex')};
}
const active=fn=>fn?.slug===slug&&fn.status==='ACTIVE'&&fn.verify_jwt===false
 &&typeof fn.id==='string'&&Number.isSafeInteger(fn.version);

export async function deploy(env,{reader=readBlob,send=sendOnce}={}){
 if(env.GITHUB_REPOSITORY!=='DeadelusTV/deadelusTV'||env.GITHUB_REF!=='refs/heads/main'
  ||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'
  ||!/^[a-f0-9]{40}$/.test(env.APPROVED_COMMIT||'')||env.APPROVED_COMMIT!==env.GITHUB_SHA
  ||!['deploy','restore-v5'].includes(env.RELEASE_OPERATION)
  ||!/^[1-9]\d*$/.test(env.EXPECTED_VERSION||'')
  ||!Number.isSafeInteger(Number(env.EXPECTED_VERSION))){
  throw new Error('Demande de livraison Crew invalide. Aucun envoi.');
 }
 const commit=env.RELEASE_OPERATION==='restore-v5'?rollbackCommit:env.APPROVED_COMMIT;
 const {sources,sha256}=getBundle(commit,reader);
 if(sha256!==env.APPROVED_BUNDLE)throw new Error('Empreinte du bundle Crew différente. Aucun envoi.');
 const token=env.SUPABASE_CREW_ACCESS_TOKEN;
 if(!/^[A-Za-z0-9_-]+$/.test(token||''))throw new Error('Jeton de livraison Crew indisponible.');
 const headers={authorization:'Bearer '+token,accept:'application/json'};
 let previous;
 try{
  const response=await send(endpoint+'/'+slug,{method:'GET',headers});
  if(response.status!==200)throw Error();
  previous=JSON.parse(response.text);
 }catch{throw new Error('Fonction active non vérifiée. Aucun envoi.');}
 if(!active(previous)||previous.version!==Number(env.EXPECTED_VERSION))throw new Error('Version ou configuration Crew inattendue. Aucun envoi.');
 const boundary='crew-'+randomUUID();
 const metadata=JSON.stringify({name:slug,entrypoint_path:'index.ts',verify_jwt:false});
 const body=Buffer.concat([
  Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n'+metadata+'\r\n'),
  ...sources.map(([name,content])=>Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\n\r\n'+content+'\r\n')),
  Buffer.from('--'+boundary+'--\r\n'),
 ]);
 try{
  const reply=await send(endpoint+'/deploy?slug='+slug,{method:'POST',body,headers:{
   ...headers,'content-type':'multipart/form-data; boundary='+boundary,'content-length':body.length,
  }});
  if(reply.status!==201)throw Error();
  const next=JSON.parse(reply.text);
  if(!active(next)||next.id!==previous.id||next.version<=previous.version)throw Error();
  return {version:next.version,commit,sha256,verifyJwt:false};
 }catch{throw new Error('Résultat de livraison Crew non confirmé. Vérifier la version active avant toute nouvelle opération.');}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv[2]==='hash'){
  try{
   const commit=process.argv[3]==='restore-v5'?rollbackCommit:process.argv[3];
   if(!/^[a-f0-9]{40}$/.test(commit||''))throw new Error('Commit attendu.');
   console.log(getBundle(commit).sha256);
  }catch(error){console.error(error.message);process.exitCode=1;}
 }else{
  deploy(process.env).then(result=>console.log(JSON.stringify(result)),error=>{console.error(error.message);process.exitCode=1;});
 }
}
