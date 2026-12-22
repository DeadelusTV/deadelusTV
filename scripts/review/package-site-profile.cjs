'use strict';
// Review archive only. Never commits, pushes, applies patches or publishes.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const base=path.resolve(__dirname,'../..');process.chdir(base);
const out=path.resolve(process.env.SITE_PROFILE_REVIEW_OUTPUT||path.join(base,'../site-profil-01ab-review-20261202'));
const stage=path.join(out,'archive'),zip=path.join(out,'SITE-PROFIL-01AB-revue-cumulative-20261202.zip');
if(fs.existsSync(stage)||fs.existsSync(zip))throw Error('Archive target already exists; choose a fresh review output directory');
const git=args=>cp.execFileSync('git',args,{encoding:'utf8'}).trim();
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const clean=text=>text
  .replace(/sb_publishable_[A-Za-z0-9_-]+/g,'REVIEW_REDACTED_PUBLISHABLE_KEY')
  .replace(/C:[\\/]+Users[\\/]+[^\\/\s"]+[\\/]+/gi,'<USER_HOME>/');
const write=(relative,content)=>{const file=path.join(stage,relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content);};
const summary=JSON.parse(fs.readFileSync(path.join(out,'results/summary.json'),'utf8'));
if(summary.allPassed!==true)throw Error('Qualification incomplete');
const visual=JSON.parse(fs.readFileSync(path.join(out,'visual-stability.json'),'utf8'));
if(visual.opens!==10||!visual.avatarStable||!visual.avatarLoaded||!visual.menuStable||!visual.buttonsStable||
   visual.avatarMutations!==0||visual.permissionChecks!==visual.permissionChecksAtStart||
   visual.identityChecks!==visual.identityChecksAtStart||visual.violations.length)throw Error('Browser stability qualification failed');
const idleVisual=JSON.parse(fs.readFileSync(path.join(out,'visual-idle.json'),'utf8'));
if(idleVisual.minutes!==10||idleVisual.permissionChecks!==0||idleVisual.identityChecks!==0||idleVisual.violations.length)
  throw Error('Browser inactivity qualification failed');
const changed=git(['ls-files','--modified','--others','--exclude-standard']).split(/\r?\n/).filter(Boolean).sort();
const allowed=/^(package\.json|public\/(assets\/site-auth\.js|modules\/phasmophobia\/news-access\.js|index\.html|admin\/access-center\.html)|scripts\/(helpers\/(account-dom|no-network|site-auth-fixture)\.cjs|measure_site_auth\.cjs|test_(crew_twitch_ui|daily_pass|dcg_admin_account_access|journal_account_access|site_auth_cache|site_auth_asset_versions)\.cjs|review\/(site-profile-server\.cjs|site-profile-bootstrap\.js|site-profile-audit\.js|qualify-site-profile\.cjs|package-site-profile\.cjs)))$/;
for(const file of changed)if(!allowed.test(file))throw Error('File outside review allowlist: '+file);
const sources=[];
for(const file of changed){
  const raw=fs.readFileSync(file),copy=Buffer.from(clean(raw.toString('utf8')));
  write('files/'+file,copy);sources.push({path:file,sourceSha256:hash(raw),archivedSha256:hash(copy),redacted:!raw.equals(copy)});
}
const tracked=git(['diff','--name-only','HEAD']).split(/\r?\n/).filter(Boolean);
let patch=cp.execFileSync('git',['diff','--no-ext-diff','--binary','HEAD','--',...tracked],{encoding:'utf8'});
for(const file of changed.filter(f=>!tracked.includes(f))){
  let text=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
  if(!text.endsWith('\n'))throw Error('New file has no final newline: '+file);
  const lines=text.slice(0,-1).split('\n');
  patch+=`diff --git a/${file} b/${file}\nnew file mode 100644\n--- /dev/null\n+++ b/${file}\n@@ -0,0 +1,${lines.length} @@\n`+lines.map(l=>'+'+l).join('\n')+'\n';
}
write('diff/cumulatif-revue.patch',clean(patch));
for(const file of fs.readdirSync(path.join(out,'results'))){
  if(!/\.(json|txt)$/.test(file))throw Error('Unexpected result file');
  write('results/'+file,clean(fs.readFileSync(path.join(out,'results',file),'utf8')));
}
for(const file of ['visual-stability.json','visual-dom.txt','visual-outage-dom.txt','visual-browser.json','visual-idle.json'])
  write('visual/'+file,clean(fs.readFileSync(path.join(out,file),'utf8')));
for(const file of ['visual-first-open.jpg','visual-ten-opens.jpg','visual-simulated-outage.jpg','visual-idle.jpg'])
  write('visual/'+file,fs.readFileSync(path.join(out,file)));
const refs={branch:'codex/site-profil-01',baseBranch:'developpement/tcg-attente',head:git(['rev-parse','HEAD']),
  development:git(['rev-parse','origin/developpement/tcg-attente']),main:git(['rev-parse','origin/main']),
  mainAhead:git(['rev-list','--count','origin/developpement/tcg-attente..origin/main']),developmentAhead:git(['rev-list','--count','origin/main..origin/developpement/tcg-attente'])};
write('context/references-locales.json',JSON.stringify(refs,null,2)+'\n');
write('LIRE-AVANT-REVUE.txt',`SITE-PROFIL-01AB — Revue cumulative locale du 2 décembre 2026

Cette archive contient les ${changed.length} fichiers modifiés ou ajoutés du worktree, le diff cumulatif de revue, les preuves et les mesures. Base : developpement/tcg-attente, ${refs.head}.
Aucun commit, push, merge, déploiement, accès à une base distante ou appel réel aux API Supabase/Twitch n'a été effectué pendant cette revue. Aucun transfert vers main n'a été réalisé. Le serveur local a été arrêté après la recette.

Les deux clés publiables déjà présentes dans le code source sont masquées dans les copies et le diff par REVIEW_REDACTED_PUBLISHABLE_KEY. Ce diff expurgé est un document de revue, pas un patch à appliquer directement. Les empreintes source et archive sont distinctes et déclarées dans REVIEW_MANIFEST.json. Aucun secret privé, jeton de session réel, fichier .env, profil navigateur, historique, configuration Git ou donnée de base n'est inclus. Les identités et exemples de jetons des tests sont fictifs.

Contenu :
- files/ : copies relatives des changements locaux ;
- diff/cumulatif-revue.patch : changements suivis et nouveaux fichiers par rapport à HEAD ;
- results/ : sorties intégrales des tests, commandes, codes de sortie, syntaxe, contrôle statique et mesures JSON ;
- visual/ : captures de la première et de la dixième ouverture, mesures géométriques, DOM et panne simulée ;
- reports/ : borne de tolérance, cache navigateur et étude de transfert ;
- context/ : références locales sans auteurs ni identifiants personnels ;
- REVIEW_MANIFEST.sha256 : SHA-256 de tous les autres fichiers, y compris REVIEW_MANIFEST.json. Le manifeste ne s'auto-hache pas. Le SHA-256 du ZIP est fourni à côté de l'archive.

Reproductibilité : utiliser une copie de travail de revue distincte à la référence indiquée, avec Node 24 et jsdom 27.0.1 déjà disponibles localement. Les fichiers inchangés nécessaires aux tests et aux styles proviennent de cette base et ne sont pas dupliqués. Tous les tests doivent passer par le preload scripts/helpers/no-network.cjs. npm run test:site-profile exécute les 52 contrôles dédiés ; scripts/review/qualify-site-profile.cjs exécute les suites complètes avec transports interdits. Fournir NODE_PATH si jsdom est dans un répertoire local distinct et SITE_PROFILE_PYTHON pour un Python local existant. Pour les mesures avant/après, SITE_PROFILE_PREVIOUS_REVIEW doit désigner context/previous-review de cette archive extraite, ou l'archive précédente extraite. Aucun téléchargement de dépendance n'a été nécessaire ici. npm run review:site-profile lance uniquement le serveur de recette sur 127.0.0.1:4187.

La recette automatisée finale comprend 158 tests principaux et 14 tests complémentaires, tous réussis. Les 40 scénarios de cache acquis sont conservés ; quatre montages ouvrent explicitement le menu quand leur scénario nécessite une revalidation à expiration. Onze nouveaux scénarios vérifient 01A/01B. Le journal reproduction-avant-correctif.txt contient volontairement neuf échecs et un succès sur les dix premiers nouveaux cas, avant correction. reproduction-crew-en-cours.txt reproduit aussi l'expiration Crew pendant une autre vérification : ce sont des preuves de reproduction, pas le résultat final.

Les captures ont été lues visuellement dans Chrome local. Les interfaces de navigation externes étaient neutralisées, les fournisseurs entièrement fictifs, les requêtes locales limitées aux ressources et à l'enregistrement de preuves. Aucun SDK distant n'a été chargé.
`);
write('reports/01-recette-visuelle.txt',`RECETTE VISUELLE DANS CHROME LOCAL

Chrome (User-Agent 158), viewport CSS 958 × 910. Page locale dédiée reprenant le véritable en-tête, les styles styles.css, site-auth.css, contact-centre.css et les scripts site-auth.js, news-access.js et contact-centre.js du worktree.
L'identité « Compte Fictif 01 », son avatar SVG abstrait, ses permissions et notifications sont fictifs. L'image HTTPS fictive est redirigée vers un SVG local avant toute requête. Aucun véritable fournisseur n'est chargé.

Résultat après dix réouvertures : 6 vérifications de permissions avant/après, 2 contrôles d'identité avant/après (dont celui du support), zéro reconstruction du nœud avatar, avatar chargé, géométrie du menu et des huit contrôles visibles identique sur les dix observations, aucun masquage inattendu des liens News/Carnet/Crew, aucune violation CSP ni tentative de transport interdit.
La nouvelle séquence « Dix minutes fermées » avance ensuite l'horloge de dix minutes : aucun contrôle d'affichage supplémentaire de permissions ou d'identité. Sa preuve propre est visual-idle.json et sa capture visual-idle.jpg. Les minuteries de sécurité continuent à expirer localement les informations ; l'avatar reste stable.
Le banc attend deux frames rendues pour chaque ouverture avant de fermer le menu ; une attente temporelle fixe avait produit des mesures de menu déjà fermé et a été remplacée. La dernière séquence complète est celle conservée dans visual-stability.json.

La panne simulée ultérieure vise News, Carnet et Crew : ces liens disparaissent, les autres services confirmés gardent leurs boutons. Les indicateurs de géométrie et de visibilité du fichier visual-browser.json deviennent donc intentionnellement faux dans la phase simulated-outage. Ils ne décrivent pas la séquence de stabilité ; celle-ci est figée séparément dans visual-stability.json.

Le serveur ne possède aucun client sortant. CSP : connect-src self, scripts/images/styles locaux, frames et workers interdits. Les transports applicatifs sont simulés ; le seul fetch natif autorisé enregistre les preuves sur la même boucle locale. Les liens ne naviguent pas. L'horloge de session est figée pendant les dix ouvertures ; l'expiration est avancée explicitement dans le scénario de panne. Cette recette valide le rendu et les interactions du menu, pas une authentification réelle.
`);
const previous=path.resolve(process.env.SITE_PROFILE_PREVIOUS_REVIEW||path.join(base,'../site-profil-01-review-20261202/archive'));
const oldManifest=JSON.parse(fs.readFileSync(path.join(previous,'REVIEW_MANIFEST.json'),'utf8'));
const previousSources=[];
for(const file of ['public/assets/site-auth.js','public/modules/phasmophobia/news-access.js']){
  const raw=fs.readFileSync(path.join(previous,'files',file));
  const record=oldManifest.sources.find(s=>s.path===file);
  if(!record||hash(raw)!==record.archivedSha256)throw Error('Previous review source changed: '+file);
  write('context/previous-review/files/'+file,raw);previousSources.push(record);
}
const previousZip=path.resolve(base,'../site-profil-01-review-20261202/SITE-PROFIL-01-revue-technique-20261202.zip');
const previousZipSha256=hash(fs.readFileSync(previousZip));
if(previousZipSha256!=='3e272f26aabf6d8376cc031153b685410e98239cc4a981c8a4eb6b819fca62d6')
  throw Error('Previous independent-review archive changed');
write('context/previous-review/REVIEW_MANIFEST.json',JSON.stringify({sources:previousSources,previousZipSha256},null,2)+'\n');
write('reports/05-site-profil-01a.txt',`SITE-PROFIL-01A — REVALIDATION LIÉE AUX INTERFACES VISIBLES

scheduleDisplayExpiry ne lance plus de renouvellement lorsque le menu et News sont fermés, ni lorsque la page News ou le document est masqué. À la réouverture, ensureDisplayPermissions déclenche une seule vérification partagée si le cache est périmé. Menu ou News ouverts conservent la revalidation à expiration, sans reconstruction de l'avatar ni remise à zéro visuelle générale.

La session dispose d'un temporisateur indépendant, toujours actif. Les minuteries Crew et staleTimer continuent à masquer les états périmés en mémoire, même à interfaces fermées, sans requête réseau. Une reprise de visibilité réapplique les échéances de sécurité ; elle ne vérifie les permissions que si une interface concernée est visible. News signale ses ouvertures et fermetures et observe le masquage de sa page pour réarmer ou annuler la planification.

SIGNED_IN répété avec même session, même jeton d'accès et même jeton fournisseur est ignoré à interfaces fermées ; à interface visible, seul un cache périmé entraîne une vérification mutualisée. Une identité/session ou des credentials différents conservent une actualisation nécessaire et invalident les anciennes réponses. TOKEN_REFRESHED, USER_UPDATED et refresh explicite restent pris en compte.

Comparaison avec le code exact expurgé de la revue précédente, dont les empreintes sont vérifiées : dix minutes fermées passent de 60 contrôles de permissions et 10 d'identité à 0 et 0. Dix SIGNED_IN identiques passent de 60 nouveaux contrôles de permissions à 0. La réouverture périmée déclenche un lot unique de 6 contrôles et un contrôle d'identité. Ces nombres isolent DEADELUSTV_AUTH ; les éventuels pollings métier préexistants, notamment les notifications de support, restent indépendants et inchangés.

La fausse horloge ne recule plus lorsqu'une minuterie en retard reprend après une suspension. Les tests couvrent menu ouvert, News seul, page News masquée, document masqué, session expirée, réouverture et événements Auth identiques ou différents. Les sorties finales sont dans results/mesures-inactivite-01ab-data.json et les journaux de tests.
`);
write('reports/06-site-profil-01b.txt',`SITE-PROFIL-01B — EXPIRATION CREW AVANT RENDU

expireCrewStatus centralise le contrôle : avant de supprimer display.crew, il marque le cache d'affichage comme périmé, invalide sa date de validité Crew et efface le bail mémorisé. Le rendu peut ensuite masquer le lien sans perdre la nécessité de revalidation. Ce chemin est aussi utilisé par les getters, les minuteries et la reprise de visibilité.

Après un statut valide une seconde et deux secondes de suspension des minuteries, une consultation du cache masque le lien immédiatement et déclenche une requête de statut partagée. Dix consultations concurrentes partagent cette vérification. La réponse positive future restaure le lien ; une réponse expirée, en échec ou appartenant à l'ancienne session ne le peut pas. Aucun statut ni bail expiré n'est prolongé.
Si Crew expire pendant qu'un autre service retient encore le lot de vérifications, une marque persistante déclenche un seul nouveau lot mutualisé à sa terminaison, uniquement si une interface reste visible. Une réponse Crew terminée, même négative, acquitte cette marque et ne crée pas une boucle de tentatives. Ce cas supplémentaire est couvert par le onzième scénario.

La mesure avant/après confirme 0 requête de statut avec lien non restauré dans l'ancienne archive, contre 1 requête et restauration dans le correctif. Si les interfaces sont fermées, l'expiration masque seulement le raccourci ; la revalidation attend l'ouverture. Les restrictions d'origine, la séparation Admin/Twitch et tous les contrôles serveur restent inchangés.

La révision commune devient site-profil-01ab-20261202-2 dans index.html, admin/access-center.html et le banc local. La réserve antérieure sur la revalidation HTTP réelle du HTML reste entière ; aucun contrôle distant ni transfert vers main n'a été effectué.
`);
write('reports/02-tolerance.txt',`BORNE NON RENOUVELABLE DE LA TOLÉRANCE

La revue a identifié un cas limite supplémentaire : des événements Auth successifs pouvaient annuler le cycle en cours et repousser la disparition visuelle d'une ancienne permission. Le correctif ajoute validUntil par service et un temporisateur staleTimer indépendant des générations Auth.

Une réponse positive vérifiée fixe validUntil à l'instant de sa réception + 60 secondes. Après cette validité, le raccourci disparaît au plus tard 15 secondes plus tard, y compris si des tentatives sont interrompues et relancées. Un nouvel essai, un clic, un échec ou un événement Auth ne repousse pas cette échéance. Seule une nouvelle réponse positive peut le faire. Un refus ou un échec terminé ferme le lien immédiatement. Le budget commun de chaque tentative reste aussi de 15 secondes, identité comprise. Les métadonnées utilisateur n'accordent aucun droit.

Tests ajoutés : quatre tentatives successives qui expirent après le premier échec ; événements USER_UPDATED répétés toutes les cinq secondes ; vérification que le lien disparaît à 75 secondes depuis la dernière réponse positive puis reste masqué ; restauration uniquement après une nouvelle vérification positive. Les réponses périmées restent exclues par les garde-fous de requête et de génération.

Crew conserve sa borne propre expires_at : un statut ou bail expiré ne bénéficie pas de cette tolérance. Déconnexion et changement de compte/session effacent immédiatement l'état. Les contrôles serveur et RLS sont inchangés.
`);
write('reports/03-cache-navigateur.txt',`INVALIDATION DU CACHE NAVIGATEUR DES SCRIPTS

Constat initial : site-auth.js utilisait une ancienne révision sur index.html et une autre sur admin/access-center.html ; news-access.js n'avait aucune révision. Ces URL ne garantissaient pas que les deux nouvelles API d'affichage seraient chargées ensemble.

Modification locale : les trois références utilisent rev=site-profil-01ab-20261202-2. Le test scripts/test_site_auth_asset_versions.cjs vérifie leur présence et leur cohérence. Toute nouvelle modification de ces scripts avant publication devra entraîner une nouvelle révision commune. Le SDK reste à sa version existante, sans mise à niveau.

La clé de cache HTTP inclut au minimum la méthode et l'URI cible ; une nouvelle URI de script évite de réutiliser l'ancienne entrée. Référence primaire : RFC 9111, section 2, https://www.rfc-editor.org/rfc/rfc9111.html#section-2 . La directive no-cache impose une validation avant réutilisation : section 5.2.2.4, https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.4 .

Réserve avant future publication : les en-têtes HTTP effectifs du HTML et le comportement d'un éventuel cache intermédiaire n'ont pas été contrôlés à distance. Le workflow local d'OVH transfère une release statique et bascule current ; il n'installe pas de règle de revalidation du HTML. Le fichier public/_headers ne comporte qu'une règle sans rapport pour admin/dcg-auth.html. Aucun service worker n'a été trouvé dans les références publiques examinées.
Il faudra vérifier, une fois autorisé, que les pages HTML sont revalidées (par exemple Cache-Control: no-cache), que la nouvelle révision est effectivement servie et qu'aucun cache intermédiaire n'ignore la query string. Les onglets déjà ouverts gardent leurs scripts jusqu'au rechargement. Aucun en-tête distant, cache ou configuration d'hébergement n'a été modifié ici.
`);
write('reports/04-transfert-main.txt',`ÉTUDE DU TRANSFERT CIBLÉ VERS MAIN — AUCUN TRANSFERT EFFECTUÉ

Références locales étudiées : main ${refs.main}, développement ${refs.development}. Développement a ${refs.developmentAhead} commits propres ; main en a ${refs.mainAhead}. news-access.js est identique entre ces références avant le correctif. site-auth.js diffère de 75 lignes, site-auth.css ajoute cinq lignes pour l'avatar, et index.html contient de nombreuses différences DCG et Contact.

Périmètre envisageable pour un futur portage séparé :
1. Reprendre uniquement dans public/assets/site-auth.js les fonctions de portée de session, cache d'affichage, bornes temporelles, mutualisation, vérifications parallèles, préchargement d'une session existante, invalidation et protection des réponses tardives.
2. Introduire les getters userId/displayPermissions et ensureDisplayPermissions nécessaires au news-access.js ciblé, en conservant les méthodes publiques existantes et l'événement auth-change compatible avec les consommateurs de main.
3. Reprendre public/modules/phasmophobia/news-access.js avec cette API commune dans le même lot.
4. Modifier dans public/index.html uniquement les deux URL de scripts, avec une révision commune propre au portage. Vérifier les autres points d'entrée au moment du portage.
5. Adapter les scénarios locaux à la structure de main : celui-ci ne contient ni accès DCG Admin, ni avatar Twitch dans son menu, ni page public/admin/access-center.html, ni package.json de cette branche. Conserver son bouton de compte et sa CSS ; aucune obligation d'y introduire l'avatar du développement pour porter le cache.

Points à exclure : menu et modules DCG/TCG, Pass, Contact et notifications absents de la référence main, liens et origine Admin dédiée propres au développement, HTML complet du développement, migrations, fonctions serveur et workflows. Le package.json et les tests DCG de développement ne doivent pas être recopiés globalement. Les tests de cache communs devront recevoir un montage adapté au DOM de main.

Le remplacement intégral de site-auth.js ou index.html par la version de développement importerait des comportements hors périmètre. Un portage par fonctions et deux références HTML, puis une qualification locale propre à main, est nécessaire. Le code d'avatar ne s'applique que là où cet avatar existe déjà.
Aucun fichier de main n'a été modifié, aucun patch main n'a été appliqué ou préparé et aucune branche n'a été fusionnée. L'étude est fondée sur ces références locales ; leurs éventuelles évolutions devront être réexaminées avant un transfert futur autorisé.
`);
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
// Fail on actual credential material or an unredacted user-home path. Fictional
// examples in test source are retained and explicitly identified as such.
for(const file of walk(stage).filter(f=>!f.endsWith('.jpg'))){
  const text=fs.readFileSync(file,'utf8');
  if(/sb_(?:publishable|secret)_[A-Za-z0-9_-]{16,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{16,}\.eyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|C:[\\/]+Users[\\/]+[^\\/\s"]+[\\/]+/i.test(text))
    throw Error('Credential/PII preflight failed: '+path.relative(stage,file));
}
const payload=walk(stage).sort().map(file=>({path:path.relative(stage,file).replace(/\\/g,'/'),sha256:hash(fs.readFileSync(file)),bytes:fs.statSync(file).size}));
write('REVIEW_MANIFEST.json',JSON.stringify({format:1,scope:'local independent review only',refs,redactions:['publishable key literals','local user-home paths'],sources,payload},null,2)+'\n');
const manifest=walk(stage).sort().map(file=>hash(fs.readFileSync(file))+'  '+path.relative(stage,file).replace(/\\/g,'/')).join('\n')+'\n';
write('REVIEW_MANIFEST.sha256',manifest);
const python=process.env.SITE_PROFILE_PYTHON;if(!python)throw Error('Local Python required');
const result=cp.spawnSync(python,['-c',`import sys,zipfile,pathlib,hashlib,json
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
