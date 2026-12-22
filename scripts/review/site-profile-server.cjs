'use strict';
// Review-only loopback server. No database, SDK, remote HTTP client or proxy.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'../..'),port=Number(process.env.SITE_PROFILE_PORT||4187);
const out=path.resolve(process.env.SITE_PROFILE_REVIEW_OUTPUT||path.join(base,'../site-profil-01ab-review-20261202'));
fs.mkdirSync(out,{recursive:true});
let latest={status:'waiting-for-browser'};
const read=p=>fs.readFileSync(path.join(base,p),'utf8');
const source=read('public/index.html');
const header=source.slice(source.indexOf('<header'),source.indexOf('</header>')+9)
  .replace(/src="[^"]*logo-chaine\.png"/g,'src="/logo.svg"');
const defs=source.slice(source.indexOf('<svg xmlns='),source.indexOf('</svg>')+6);
const html=`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SITE-PROFIL-01 — Revue locale fictive</title><link rel="icon" href="/logo.svg">
<link rel="stylesheet" href="/assets/styles.css"><link rel="stylesheet" href="/assets/site-auth.css"><link rel="stylesheet" href="/assets/contact-centre.css"><link rel="stylesheet" href="/review.css">
<script src="/review-bootstrap.js" defer></script><script src="/assets/site-auth.js?rev=site-profil-01ab-20261202-2" defer></script>
<script src="/assets/contact-centre.js" data-contact-host="site" defer></script><script src="/modules/phasmophobia/news-access.js?rev=site-profil-01ab-20261202-2" defer></script><script src="/review-audit.js" defer></script>
</head><body>${defs}${header}<main class="container review-main"><p class="eyebrow">BANC DE RECETTE — IDENTITÉ FICTIVE</p><h1>Mon compte, en conditions locales</h1>
<p>Scripts et styles du worktree. Horloge simulée figée ; aucun fournisseur distant.</p>
<div class="review-controls"><button id="review-reset">Nouvelle mesure</button><button id="review-ten">Exécuter dix réouvertures</button><button id="review-idle">Dix minutes fermées</button><button id="review-expire">Expiration et panne simulées</button></div>
<p id="review-summary" role="status">Préparation…</p><pre id="review-results"></pre>
<section id="page-phasmophobia"><details data-phasma-section="news"><summary>Actualités Phasmophobia — contrôle du raccourci</summary><div id="phasma-news-editor-access" hidden><a id="phasma-news-editor-link" href="#review-news" hidden>Gérer les News</a></div></details></section>
<p class="review-note">Les liens de navigation sont neutralisés dans ce banc d’essai. Les boutons de connexion et déconnexion restent reliés au fournisseur fictif.</p></main></body></html>`;
const allowed={
  '/':()=>['text/html; charset=utf-8',html],
  '/assets/styles.css':()=>['text/css; charset=utf-8',read('public/assets/styles.css')],
  '/assets/site-auth.css':()=>['text/css; charset=utf-8',read('public/assets/site-auth.css')],
  '/assets/contact-centre.css':()=>['text/css; charset=utf-8',read('public/assets/contact-centre.css')],
  '/assets/site-auth.js':()=>['text/javascript; charset=utf-8',read('public/assets/site-auth.js')],
  '/assets/contact-centre.js':()=>['text/javascript; charset=utf-8',read('public/assets/contact-centre.js')],
  '/modules/phasmophobia/news-access.js':()=>['text/javascript; charset=utf-8',read('public/modules/phasmophobia/news-access.js')],
  '/review-bootstrap.js':()=>['text/javascript; charset=utf-8',read('scripts/review/site-profile-bootstrap.js')],
  '/review-audit.js':()=>['text/javascript; charset=utf-8',read('scripts/review/site-profile-audit.js')],
  '/review.css':()=>['text/css; charset=utf-8',`.review-main{padding:42px 0;max-width:1180px}.review-main h1{font-size:38px;margin:12px 0}.review-main p{line-height:1.7}.review-controls{display:flex;flex-wrap:wrap;gap:12px;margin:24px 0}.review-controls button{border:1px solid #92734c;border-radius:6px;padding:12px;background:#342d23;color:#eddec7;cursor:pointer}#review-summary{color:#ebd2a1;font-weight:bold}#review-results{font:13px/1.6 monospace;white-space:pre-wrap;background:#18191b;border:1px solid #494034;padding:20px;margin:20px 0;max-width:750px}.review-note{color:#aaa;font-size:13px;margin:28px 0}#page-phasmophobia{max-width:750px;padding:20px;border:1px solid #494034}#page-phasmophobia a{display:block;color:#ebd2a1;padding:20px 0}`],
  '/logo.svg':()=>['image/svg+xml',`<svg xmlns="http://www.w3.org/2000/svg" width="42" height="42"><rect width="42" height="42" rx="8" fill="#30271b"/><text x="21" y="29" text-anchor="middle" font-size="28" fill="#ebd2a1">D</text></svg>`],
  '/avatar.svg':()=>['image/svg+xml',`<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76"><rect width="76" height="76" rx="38" fill="#30271b"/><circle cx="38" cy="28" r="13" fill="#ebd2a1"/><path d="M14 68a24 24 0 0 1 48 0" fill="#ebd2a1"/></svg>`]
};
const requests=[];
const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){res.writeHead(403);res.end();return;}
  const url=new URL(req.url,'http://127.0.0.1:'+port);requests.push({method:req.method,path:url.pathname});
  if(url.pathname==='/evidence'&&req.method==='POST'){
    let data='';req.on('data',chunk=>{data+=chunk;if(data.length>1000000)req.destroy();});
    req.on('end',()=>{try{latest=JSON.parse(data);fs.writeFileSync(path.join(out,'visual-browser.json'),JSON.stringify({...latest,localRequests:requests},null,2)+'\n');res.end('ok');}catch{res.writeHead(400);res.end();}});return;
  }
  if(url.pathname==='/evidence'&&req.method==='GET'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(latest));return;}
  if(req.method!=='GET'||!allowed[url.pathname]){res.writeHead(404);res.end('Local resource not allowed');return;}
  const [type,body]=allowed[url.pathname]();res.setHeader('Content-Type',type);res.end(body);
});
server.listen(port,'127.0.0.1',()=>console.log('Local review: http://127.0.0.1:'+port));
process.on('SIGINT',()=>server.close(()=>process.exit(0)));
