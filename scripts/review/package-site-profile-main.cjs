'use strict';
// Packages a local review. No commit, push, merge, application or deployment.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const base=path.resolve(__dirname,'../..');process.chdir(base);
const out=path.resolve(process.env.SITE_PROFILE_REVIEW_OUTPUT||path.join(base,'../site-profil-02-review-20261202'));
const stage=path.join(out,'archive'),zip=path.join(out,'SITE-PROFIL-02-main-revue-20261202.zip');
if(fs.existsSync(stage)||fs.existsSync(zip))throw Error('Use a fresh review output directory');
const git=args=>cp.execFileSync('git',args,{encoding:'utf8'}).trim();
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const clean=text=>text.replace(/sb_publishable_[A-Za-z0-9_-]+/g,'REVIEW_REDACTED_PUBLISHABLE_KEY')
  .replace(/C:[\\/]+Users[\\/]+[^\\/\s"]+[\\/]+/gi,'<USER_HOME>/');
const write=(relative,data)=>{const file=path.join(stage,relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data);};
const summary=JSON.parse(fs.readFileSync(path.join(out,'results/summary.json'),'utf8'));
if(!summary.allPassed||!summary.preservation.preserved||summary.preservation.files!==283)throw Error('Local qualification or preservation incomplete');
const visual=JSON.parse(fs.readFileSync(path.join(out,'visual-stability.json'),'utf8'));
if(visual.opens!==10||!visual.nativeButtonStable||visual.nativeButtonMutations!==0||visual.nativeButtonLabel!=='Compte'||
  !visual.menuStable||!visual.buttonsStable||!visual.noUnexpectedPermissionHiding||visual.violations.length||
  visual.permissionChecks!==visual.permissionChecksAtStart||visual.identityChecks!==visual.identityChecksAtStart)throw Error('Visual stability failed');
const idle=JSON.parse(fs.readFileSync(path.join(out,'visual-idle.json'),'utf8'));
if(idle.minutes!==10||idle.permissionChecks!==0||idle.identityChecks!==0||idle.violations.length)throw Error('Browser inactivity budget exceeded');
const changed=git(['ls-files','--modified','--others','--exclude-standard']).split(/\r?\n/).filter(Boolean).sort();
const allowed=/^(public\/(assets\/site-auth\.js|index\.html|modules\/phasmophobia\/news-access\.js)|scripts\/(helpers\/(account-dom|no-network|site-auth-fixture)\.cjs|test_(crew_twitch_ui|journal_account_access|site_profile_main|site_profile_main_scope)\.cjs|measure_site_profile_main\.cjs|review\/(site-profile-main-server\.cjs|site-profile-main-bootstrap\.js|site-profile-main-audit\.js|qualify-site-profile-main\.cjs|package-site-profile-main\.cjs)))$/;
for(const file of changed)if(!allowed.test(file))throw Error('File outside main-port allowlist: '+file);
const sources=[];for(const file of changed){
  const raw=fs.readFileSync(file),copy=Buffer.from(clean(raw.toString('utf8')));
  write('files/'+file,copy);sources.push({path:file,sourceSha256:hash(raw),archivedSha256:hash(copy),redacted:!raw.equals(copy)});
}
const tracked=git(['diff','--name-only','HEAD']).split(/\r?\n/).filter(Boolean);
let patch=cp.execFileSync('git',['diff','--no-ext-diff','--binary','HEAD','--',...tracked],{encoding:'utf8'});
for(const file of changed.filter(f=>!tracked.includes(f))){
  const text=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');if(!text.endsWith('\n'))throw Error('Missing final newline: '+file);
  const lines=text.slice(0,-1).split('\n');
  patch+=`diff --git a/${file} b/${file}\nnew file mode 100644\n--- /dev/null\n+++ b/${file}\n@@ -0,0 +1,${lines.length} @@\n`+lines.map(l=>'+'+l).join('\n')+'\n';
}
write('diff/site-profil-02-main.patch',clean(patch));
for(const file of fs.readdirSync(path.join(out,'results'))){
  if(!/\.(json|txt)$/.test(file))throw Error('Unexpected result file');
  write('results/'+file,clean(fs.readFileSync(path.join(out,'results',file),'utf8')));
}
for(const file of ['visual-stability.json','visual-dom.txt','visual-idle.json','visual-outage-dom.txt','visual-browser.json'])
  write('visual/'+file,clean(fs.readFileSync(path.join(out,file),'utf8')));
for(const file of ['visual-first-open.jpg','visual-ten-opens.jpg','visual-idle.jpg','visual-outage.jpg'])write('visual/'+file,fs.readFileSync(path.join(out,file)));
const head=git(['rev-parse','HEAD']),main=git(['rev-parse','origin/main']);
if(head!==main||head!=='c8cfcdf9ae2bb6a034c49bd29aa3e874339bf9c4')throw Error('Unexpected main base or a local commit was created');
const parentZip=path.resolve(base,'../site-profil-01ab-review-20261202/SITE-PROFIL-01AB-revue-cumulative-20261202.zip');
const parentSha256=hash(fs.readFileSync(parentZip));
if(parentSha256!=='d69e284d4923c8ad0004225bc69eeb7f66a3552c2445bfb4e1921bd8bb52967a')throw Error('Validated 01AB archive changed');
const refs={repository:'DeadelusTV/deadelusTV',baseBranch:'main',baseCommit:head,localBranch:git(['branch','--show-current']),
  approvedSourceArchive:'SITE-PROFIL-01AB-revue-cumulative-20261202.zip',approvedSourceSha256:parentSha256};
write('context/references.json',JSON.stringify(refs,null,2)+'\n');
for(const file of ['public/assets/site-auth.js','public/modules/phasmophobia/news-access.js','public/index.html'])
  write('context/main-before/'+file,clean(cp.execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'})));
write('LIRE-AVANT-REVUE.txt',`SITE-PROFIL-02 — Portage ciblé du menu Mon compte vers main

Lot local pour revue indépendante, basé sur main ${head}, relu depuis un clone GitHub indépendant. Aucun commit, push, merge ou déploiement. Le worktree SITE-PROFIL-01AB est préservé : contenu des 283 fichiers, branche, HEAD et état Git identiques avant/après, attestés dans results/preservation-01ab.json. L'archive 01AB acceptée conserve également son SHA-256.

Trois fichiers publics changent : public/assets/site-auth.js, public/modules/phasmophobia/news-access.js et les deux URL de scripts dans public/index.html. Le bouton Twitch/Compte natif et la CSS de main sont conservés. Aucun avatar Twitch, module ou entrée DCG, Contact, Pass ou page d'administration du développement n'est introduit. Aucune migration, fonction serveur, règle RLS ou configuration distante n'est modifiée.

L'archive contient ${changed.length} fichiers modifiés/ajoutés, le diff cumulatif de ce worktree depuis main, les résultats automatisés, les mesures et les captures locales. Les copies et le diff masquent les deux clés publiables déjà présentes dans le code par REVIEW_REDACTED_PUBLISHABLE_KEY. Le diff est destiné à la revue ; il n'est pas directement applicable avec ces occultations. Le manifeste distingue empreinte du fichier source et empreinte de sa copie expurgée. Aucun secret privé, jeton réel, .env, profil navigateur, historique, configuration Git ou donnée de base n'est inclus ; les exemples de credentials et identités des tests sont fictifs.

Reproductibilité : utiliser une copie de travail de revue distincte du dépôt à la référence main ci-dessus. Les fichiers inchangés nécessaires aux tests et aux styles proviennent de cette base. Node 24, jsdom 27.0.1 et un Python local existant suffisent. Aucun téléchargement de dépendance n'a été nécessaire ici et aucun package.json du développement n'a été importé. Fournir NODE_PATH vers jsdom si nécessaire et SITE_PROFILE_PYTHON vers Python, puis exécuter node scripts/review/qualify-site-profile-main.cjs. Les processus de test chargent scripts/helpers/no-network.cjs et interdisent tout transport réel. Pour répéter aussi l'attestation de préservation, le cliché local preservation-01ab-before.json est nécessaire ; il n'est pas archivé car le rapport agrégé suffit à la revue.

Une revue indépendante peut exécuter les tests sans ce cliché par la commande suivante :
node --require ./scripts/helpers/no-network.cjs --test scripts/test_site_profile_main.cjs scripts/test_site_profile_main_scope.cjs scripts/test_journal_account_access.cjs scripts/test_crew_twitch_ui.cjs scripts/test_crew_twitch_access.cjs scripts/test_frontend_consent.cjs scripts/test_twitch_floating.cjs scripts/test_phasmo_news_collaboration.cjs
Les mesures se répètent par node --require ./scripts/helpers/no-network.cjs scripts/measure_site_profile_main.cjs.

La recette visuelle se reproduit par node scripts/review/site-profile-main-server.cjs sur 127.0.0.1:4188. Elle utilise les scripts et styles du portage avec un fournisseur entièrement fictif et une politique CSP restrictive. Les liens ne naviguent pas ; les seuls échanges HTTP natifs concernent les ressources de boucle locale et l'enregistrement de preuves. Aucun SDK distant n'est chargé. Le serveur a été arrêté après la recette.

REVIEW_MANIFEST.sha256 couvre tous les autres fichiers de l'archive, y compris REVIEW_MANIFEST.json. Il ne s'auto-hache pas. L'empreinte du ZIP est fournie à côté de l'archive.
`);
write('reports/01-portage-et-perimetre.txt',`PORTAGE ET PÉRIMÈTRE

Source fonctionnelle : SITE-PROFIL-01AB validé. Le code commun de cache est adapté au menu de main : News, Carnet et Crew uniquement. La portée utilisateur/session, le cache mémoire de 60 secondes, les bornes non renouvelables de 15 secondes, la mutualisation, la parallélisation, le préchargement d'une session existante et le rejet des réponses tardives sont conservés.

Les renouvellements automatiques ne se produisent que si le menu ou News sont visibles. Les interfaces fermées ne déclenchent pas de polling de permissions ; l'expiration de session et les échéances de sécurité restent indépendantes. Les SIGNED_IN identiques ne renouvellent pas injustement le cache ; TOKEN_REFRESHED, USER_UPDATED, les changements de credentials et refresh explicite conservent leurs effets nécessaires.

Crew est masqué dès l'expiration de son statut ou bail. La nécessité de renouvellement est inscrite avant le rendu et conservée si un autre contrôle retient le lot. Une vérification partagée peut rétablir le lien après confirmation positive, sans prolonger l'ancien statut. Les parcours Helper/Saisie et Admin/Gestion sont conservés.

Adaptations propres à main : absence complète du contrôle RPC DCG, des liens et origines Admin dédiées de développement, de Contact et de l'avatar Twitch. Le bouton et ses nœuds SVG/texte restent ceux de main. Le contenu de l'événement deadelustv:auth-change reste { authenticated }, avec les nouveaux getters d'affichage séparés. Le code signIn, son fournisseur Twitch, ses scopes et sa redirection sont identiques à main ; le SDK reste épinglé à 2.76.1. Le retour OAuth crew_auth=1 demeure indépendant.

Les tests de périmètre comparent index.html à main après retrait des seules query strings des deux scripts, comparent les fichiers serveur, Crew, publication News et CSS à leur référence main et refusent les fonctions de développement dans le code du menu. Les autres pages et fonctionnalités de main sont conservées. Aucune fusion des branches n'a été effectuée.
`);
write('reports/02-tests-et-mesures.txt',`TESTS ET MESURES

79 tests Node réussis : 48 scénarios du cache commun adaptés au DOM de main, 6 contrôles spécifiques de périmètre/version/contrats et les régressions existantes Crew, Carnet, consentements, lecteur Twitch et collaboration News. Les scénarios internes des tests existants vérifient aussi 26 contrôles serveur Crew sur HTTP simulé, 9 cas Carnet et 10 parcours Crew UI. Les états viewer, News, Carnet, Helper, Admin Crew et droits cumulés sont couverts.

Sont vérifiés : dix réouvertures, clics et requêtes concurrents, expiration et révocation, échecs isolés ou réseau, déconnexion et changement de compte/session pendant les requêtes, renouvellement du jeton, événements Auth répétés, inactivité de dix minutes, News visible seul ou masqué, session expirée, reprise des temporisateurs, expiration Crew suivie d'une réponse positive et Crew expirant pendant un autre contrôle. Les bornes de tolérance ne sont pas renouvelées par les échecs ou les interruptions.

Deux anciens tests de main reçoivent les doubles DOM et clearTimeout nécessaires au cache. Le montage Crew simule le parent du panneau de connexion et son assertion Helper suit le comportement déjà présent dans main : la console Admin reste masquée au Helper. Aucun code Crew de production n'est changé.

Mesures sur le même DOM/fournisseur fictif, comparant le code de HEAD main et le portage :
- Viewer : premier contrôle 5 lectures de permissions avant/après ; dix réouvertures 50 -> 0 lectures et 10 -> 0 contrôles d'identité ; ouverture News 2 -> 0 lectures et 1 -> 0 contrôle d'identité.
- Droits cumulés : premier contrôle 4 -> 5 lectures ; dix réouvertures 40 -> 0 lectures et 10 -> 0 contrôles d'identité ; ouverture News 1 -> 0 lecture. La lecture initiale supplémentaire résulte de la parallélisation systématique des deux contrôles News, déjà validée dans 01AB.
- Dix minutes fermées : 0 -> 0 lecture et contrôle d'identité, pour les deux profils. Main n'avait pas le polling introduit puis corrigé dans les premières itérations du cache ; le portage n'en introduit pas.
- Dix SIGNED_IN identiques : viewer 50 -> 0 lectures supplémentaires ; droits cumulés 40 -> 0.

Les sorties intégrales, codes de sortie, versions du runtime et données JSON sont dans results/. git diff --check et le contrôle statique de scripts/verify-static.py réussissent. Les tests utilisent uniquement des fournisseurs simulés, sans requête vers une base ou une API réelle.
`);
write('reports/03-recette-visuelle-et-version.txt',`RECETTE VISUELLE ET VERSION DES SCRIPTS

Chrome local, viewport CSS ${visual.viewport[0]} × ${visual.viewport[1]}, identité Compte Fictif Main. Le banc reproduit l'en-tête et les styles de main ; il charge uniquement les deux scripts du portage, les doubles de fournisseur et l'instrumentation locale.

Dix réouvertures sont observées après deux frames rendues pour chaque ouverture : 5 contrôles de permissions avant/après, 1 contrôle d'identité avant/après, aucun remplacement des nœuds du bouton Twitch/Compte, quatre contrôles visibles de dimensions constantes, aucune disparition inattendue des liens et aucune violation CSP ni tentative de transport interdit. Les dix minutes fermées n'ajoutent aucune vérification. Les captures et géométries sont conservées dans visual/.

La panne simulée ultérieure masque News, Carnet et Crew et conserve la déconnexion. Les indicateurs de géométrie du fichier visual-browser.json deviennent donc intentionnellement faux dans la phase simulated-outage : la séquence de stabilité est figée séparément dans visual-stability.json.

Les deux URL utilisent rev=site-profil-02-20261202-1, distinct de la révision 01AB et commun au menu et à News. Le test de version confirme que ce sont les deux seules modifications de index.html. La CSS est inchangée et ne nécessite pas de nouvelle révision.

Réserve avant toute future publication : les en-têtes HTTP effectifs du HTML et le comportement d'un éventuel cache intermédiaire n'ont pas été vérifiés à distance. Le workflow de main n'est pas exécuté ni modifié ici. La revalidation du HTML et le service effectif de la nouvelle paire de scripts devront être contrôlés lorsque les opérations distantes seront autorisées. Cette recette locale ne valide pas une authentification réelle.
`);
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
for(const file of walk(stage).filter(f=>!f.endsWith('.jpg'))){
  const text=fs.readFileSync(file,'utf8');
  if(/sb_(?:publishable|secret)_[A-Za-z0-9_-]{16,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{16,}\.eyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|C:[\\/]+Users[\\/]+[^\\/\s"]+[\\/]+/i.test(text))
    throw Error('Credential/PII preflight failed: '+path.relative(stage,file));
}
const payload=walk(stage).sort().map(file=>({path:path.relative(stage,file).replace(/\\/g,'/'),sha256:hash(fs.readFileSync(file)),bytes:fs.statSync(file).size}));
write('REVIEW_MANIFEST.json',JSON.stringify({format:1,scope:'local main-port independent review',refs,redactions:['publishable key literals','local user-home paths'],sources,payload},null,2)+'\n');
write('REVIEW_MANIFEST.sha256',walk(stage).sort().map(file=>hash(fs.readFileSync(file))+'  '+path.relative(stage,file).replace(/\\/g,'/')).join('\n')+'\n');
if(!process.env.SITE_PROFILE_PYTHON)throw Error('Existing local Python required');
const result=cp.spawnSync(process.env.SITE_PROFILE_PYTHON,['-c',`import sys,zipfile,pathlib,hashlib,json
root=pathlib.Path(sys.argv[1]); target=pathlib.Path(sys.argv[2])
with zipfile.ZipFile(target,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
 for file in sorted(root.rglob('*')):
  if file.is_file(): archive.write(file,file.relative_to(root).as_posix())
with zipfile.ZipFile(target) as archive:
 assert archive.testzip() is None
 names=archive.namelist(); assert len(names)==len(set(names))
 for name in names: assert not name.startswith('/') and '..' not in pathlib.PurePosixPath(name).parts
 records=archive.read('REVIEW_MANIFEST.sha256').decode().splitlines()
 assert {r.split('  ',1)[1] for r in records}==set(names)-{'REVIEW_MANIFEST.sha256'}
 for record in records:
  expected,name=record.split('  ',1); assert hashlib.sha256(archive.read(name)).hexdigest()==expected,name
print(json.dumps({'zipCrcVerified':True,'sha256Verified':len(records),'entries':len(names)}))`,stage,zip],{encoding:'utf8'});
if(result.status!==0)throw Error(result.stderr);
const verification={...JSON.parse(result.stdout),sourceFiles:sources.length,zipSha256:hash(fs.readFileSync(zip)),zipBytes:fs.statSync(zip).size};
fs.writeFileSync(zip+'.sha256',verification.zipSha256+'  '+path.basename(zip)+'\n');
fs.writeFileSync(path.join(out,'archive-verification.json'),JSON.stringify(verification,null,2)+'\n');
console.log(JSON.stringify(verification,null,2));
