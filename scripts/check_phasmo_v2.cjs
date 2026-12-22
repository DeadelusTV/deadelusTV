'use strict';
// Comparer les sources locales au dernier état connu de TCG attente, sans modifier Git.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const base='46ee71c24afff252bc5849241850318f118607a0';
const ref='refs/remotes/origin/developpement/tcg-attente';
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024});
const adapted=new Set(['public/index.html',...[
  'news.js','news-publication.js','editor-private.html','editor-private.js',
  'editor-native.js','journal-editor.html','journal-editor-simplified.js',
  'journal-preview-publication-viewer.js'
].map(name=>'public/modules/phasmophobia/'+name)]);
const shared=['public','functions','supabase/functions'];
const lines=result=>result.trim().split('\n').filter(Boolean);
const normalize=text=>text.replace(/\r\n/g,'\n').replace(/[ \t]+$/gm,'').trimEnd();

function verify(){
  const target=git('rev-parse','--verify',ref).trim();
  const updates=lines(git('diff','--name-only',base,target,'--',...shared));
  const sources=lines(git('ls-tree','-r','--name-only',target,'--',...shared));
  const differences=lines(git('-c','core.safecrlf=false','diff','--no-renames',
    '--name-only','--diff-filter=MDT',target,'--',...shared));
  const drift=differences.filter(file=>{
    if(adapted.has(file))return false;
    const local=path.join(root,file);
    if(!fs.existsSync(local)||!/\.(?:css|js|html)$/.test(file))return true;
    return normalize(fs.readFileSync(local,'utf8'))!==normalize(git('show',target+':'+file));
  });
  const missing=[...adapted].filter(file=>!sources.includes(file)||!fs.existsSync(path.join(root,file)));
  console.log('TCG attente '+target.slice(0,7)+' · '+sources.length+' fichiers de référence dont '+adapted.size+' adaptations V2.');
  if(updates.length)console.error('Changements de TCG attente à examiner depuis '+base.slice(0,7)+'\n'+updates.join('\n'));
  if(drift.length||missing.length)console.error('Écarts à vérifier sur V2\n'+[...drift,...missing].join('\n'));
  if(updates.length||drift.length||missing.length)process.exitCode=1;
}
verify();
