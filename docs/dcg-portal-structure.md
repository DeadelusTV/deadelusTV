## Recette des admissions Viewer et Streamer — ADM-05 du 30 décembre 2026

**Préparation validée localement. La publication sur TEST conserve aussi les noms de collection de la PR 215.** La copie de travail `codex/adm-05-recette-test` repose sur `7b2985d` de `developpement/tcg-attente`. Elle associe le parcours ADM-04 validé localement à la FAQ et aux liens de contact du lot 07.4. Le chargement de `portal.js` utilise la révision `admissions-05-1` pour réunir ces modifications. La vitrine publique ne fait pas partie de cette recette.

Depuis la copie TCG du même lot, lancer `node scripts/test-adm05-parcours.mjs "<portail TEST>" "<Administration>"` avec les chemins locaux des deux autres dépôts. La simulation utilise un compte fictif, une invitation et une inscription unique après acceptation. Elle vérifie le refus de création, la pause, la reprise et le retrait d’une autorisation pendant la lecture du règlement. Le retour Twitch et le passage entre les sites sont simulés.

Avant la recette sur TEST, confirmer les versions installées des trois interfaces et les contrôles du serveur décrits dans `docs/STREAMER_CREATION_FINALIZATION.md` du dépôt TCG. Tester séparément l’invitation et l’annuaire avec des comptes vierges autorisés pour la recette. Conserver les accès existants et la carte Viewer facultative. Une première entrée réelle sur téléphone et les décisions Admin réelles restent à qualifier.

## Accès à la création Streamer — ADM-04 du 30 décembre 2026

**Validé localement par Yekelle.** La branche `codex/adm-04-parcours-streamer` du site part de `developpement/tcg-attente` au commit `b8d1327`. La vitrine publique reste inchangée.

- À l’accueil, « Je suis Streamer » indique que la création est soumise à autorisation. Le parcours Viewer, l’annuaire et les invitations restent indépendants.
- Une fois connecté, le bouton de « Mon compte » vérifie le compte à la demande. Si le propriétaire est déjà identifié sur l’accueil, il garde ses raccourcis vers la préparation ou son DCG lancé. La consultation ordinaire du portail ne déclenche aucune lecture supplémentaire des admissions.
- Une création non autorisée ou en pause laisse le joueur sur le portail avec un accès aux DCG et un bouton de vérification. En cas d’erreur technique, le portail invite à réessayer sans conclure que l’accès est refusé. Les réponses d’un autre compte sont écartées.
- Le retour Twitch utilise les mécanismes de session existants. Le jeu vérifie lui-même les droits avant le règlement de création et les autorisations de chaîne.

La fonction de lecture `tcg_streamer_access()` est préparée dans le dépôt TCG, avec les migrations ADM-02 à ADM-04. Son installation sur TEST doit précéder une éventuelle publication coordonnée des interfaces. Aucune installation réalisée pour ce lot.

Les [simulations du portail](../scripts/test_portal_multi_dcg.cjs) couvrent le retour sans inscription, la recherche Viewer après un refus, la pause, la reprise, les réponses incohérentes et le changement de compte. Les contrôles locaux utilisent des comptes fictifs. La première connexion Twitch réelle et la navigation entre les deux sites sur TEST restent à valider.

## FAQ et copie des liens — lot 07.4 du 30 décembre 2026

Comparatif local validé sur `codex/portail-07-4-faq-liens` à partir de `b8d1327`. Publication autorisée uniquement sur TEST via GitHub.

- Dans [la FAQ du portail](../public/modules/dcg/portal.js), la fin de « Bonus et soutien » distingue les avantages Twitch, le double soutien sans cumul et le plafond ×2 du Connexion Pass. Les règles, les liens et les indications de résiliation restent en place.
- Dans [Contact et Mes demandes](../public/assets/contact-centre.js), chaque adresse HTTP ou HTTPS reconnue dans un message reçoit un bouton de copie. Les boutons sont numérotés si le message contient plusieurs adresses. L’adresse reste du texte sélectionnable, sans aperçu distant. La copie se fait uniquement au clic ou au clavier. La confirmation dure trois secondes. Si le navigateur refuse l’écriture, proposer la copie manuelle.
- Le portail et le panneau d’assistance du site chargent les mêmes [styles](../public/assets/contact-centre.css) et le même script. Les notes internes sont exclues. Aucune modification du dépôt du jeu, des droits ou des données.

Les 409 tests locaux passent. Les captures Chrome à 320, 390, 768 et 1 440 px utilisent des conversations fictives. Les essais de réussite emploient un presse-papiers simulé. Le refus a aussi été vérifié en désactivant la permission dans Chrome. La copie sur téléphone réel reste à vérifier.

## Chargement et médaillon XP — lot 07.3 du 30 décembre 2026

Comparatif local validé sur `codex/portail-07-3-chargement`, à partir de la révision GitHub `39c7eb3` du lot 07.2. Publication autorisée uniquement sur TEST via GitHub.

- [Accueil](../public/index.html) et [styles du portail](../public/modules/dcg/portal.css) — conserver une hauteur minimale d’une fenêtre tant que le message initial est présent. Le premier rendu du portail retire le message et libère la hauteur. Vérifier également un changement de rubrique pendant l’attente, les refus d’accès et les inscriptions fermées.
- [Médaillon XP](../public/modules/dcg/dcg-xp.css) — une seule texture à la fois. Pour régénérer les variantes, redimensionner le PNG original de 680 px à 170 et 340 px avec Sharp, puis encoder en WebP sans perte (effort 6). À partir de 1,3 pixel physique par pixel CSS, utiliser la variante de 340 px. À partir de 3,1, conserver le PNG. Les dimensions, les animations, les récompenses et la progression restent inchangées.
- Menu partagé — charger les quatre variantes `nav-*-menu.webp` dès l’arrivée. Avec Sharp, conserver les proportions des originaux dans un carré de 128 px (152 px pour DCG), puis exporter en WebP (qualité 98, `smartSubsample`, effort 6). L’essai de téléchargement au premier clic a laissé le menu mobile sans icônes pendant environ 100 ms. Les originaux et les ressources communes de Phasmophobia restent disponibles.

Sur `#tcg` en visiteur, 128 chargements locaux dans Chrome, à 10 Mbit/s et 40 ms de latence, avec contrôle d’accès simulé en 125 ms. Huit répétitions par version, format et type de visite. À la première visite, le transfert médian passe de 705,4 à 420,2 ko sur PC et tablette à densité ×1, de 705,1 à 419,9 ko à 390 px ×1 et de 705,1 à 459,9 ko à 390 px ×3. Le plus grand élément visible s’affiche 48 à 76 ms plus tôt en médiane. Au rechargement, les écarts vont de −12 à +8 ms. Le score de décalage visuel est nul sur les 64 chargements après correction.

Les 404 tests du site avec Contact et le centre d’accès passent, ainsi que 13 scénarios complémentaires dans Chrome. Comparaison de 21 paires de captures XP, dont la progression et la récompense prête. Les mesures sur écrans simulés restent à distinguer d’une recette sur appareil réel. Sur les deux versions, toucher « DCG » depuis l’accueil DCG laisse le menu mobile ouvert.

## Accessibilité du bandeau et de Contact — lot 07.2 du 30 décembre 2026

Comparatif local validé sur `codex/portail-07-2-accessibilite` à partir de `dfc215f`, avec les changements de Contact des PR nº 210 et nº 211. Publication autorisée uniquement sur TEST via GitHub.

- Dans le [bandeau « Les DCG »](../public/modules/dcg/portal.js), Tab et Maj + Tab révèlent le lien et son contour par un défilement horizontal limité au bandeau. Le défilement animé et la préférence de réduction des animations restent gérés par les styles existants.
- Dans [Contact et Mes demandes](../public/assets/contact-centre.js), une session absente ou expirée propose « Connexion Twitch ». Une vérification temporairement impossible propose « Réessayer ». Si la vérification du site est en attente, ce bouton demande au site de la reprendre. Le lien « Retour à l’accueil » du pied de page conserve son intitulé.

Les 403 tests du site avec Contact et le centre d’accès passent. Les contrôles ciblés dans Chrome passent de 66 à 128 réussites sur 128 à 320, 390, 768 et 1 440 px. Comptes fictifs et pannes simulées, sans connexion Twitch réelle ni envoi au support.

## Navigation au clavier et liens Contact — lot 07.1 du 30 décembre 2026

Comparatif local validé sur `codex/portail-07-1-navigation`, à partir de `e6398de`. Publication autorisée uniquement vers TEST via GitHub. Vérifier l’ouverture directe de « Mes demandes » sur un téléphone connecté à Twitch après le déploiement.

- [Aller au contenu](../public/assets/app.js) déplace le focus sans remplacer la rubrique dans l’adresse. Contrôler les règles, la galerie et une invitation après F5 puis Précédent.
- [Contact et Mes demandes](../public/assets/contact-centre.js) suivent Précédent et Suivant pour les adresses directes, avec ou sans barre oblique après le dièse. La croix et Échap reviennent à la rubrique précédente connue, ou à l’accueil du site si le lien a été ouvert seul. Le menu et le pied de page conservent l’adresse de la rubrique.
- Pendant un envoi, la navigation demandée reprend à la fin de l’opération. Le brouillon reste en mémoire si la même personne ferme et rouvre la fenêtre. Une nouvelle vérification d’identité réinitialise les données privées et peut conserver le choix de l’onglet « Mes demandes ».

Sur Chrome avec comptes simulés, 100 contrôles réussis sur 100 après correction, contre 24 avant, aux largeurs de 320, 390, 768 et 1 440 px. Les 395 tests locaux de la suite du site complétée par Contact et le centre d’accès passent. Ces essais n’utilisent ni connexion Twitch réelle ni envoi au support.

## Verrou du portail sur TEST

Les administrateurs centraux disposent de deux réglages dans **DCG → Ouverture du portail**. **Portail TEST** pilote l’accès de tous, y compris des administrateurs, avec confirmation à la fermeture comme à la réouverture. **Aperçu de répétition** conserve sa date et son feu vert indépendants. Après ouverture de l’aperçu, le portail applique encore son propre contrôle.

Le site commun reste accessible. Les routes `#tcg` et `#tcg/…` passent par [le contrôle d’entrée](../public/assets/dcg-portal-access.js) avant le chargement du portail. Les [fonctions Pages](../shared/dcg-portal-gate.js) vérifient `dcg_portal_test_status` côté serveur pour le module principal et la reprise de session. Le Worker du jeu contrôle les entrées directes. Les onglets actifs relisent l’état toutes les dix secondes et les onglets suspendus au retour. Pour les onglets ouverts avant la publication, une actualisation charge ces contrôles.

La page `/dcg-attente?portail=1` attend un feu vert explicite de portée `portal_test`. Elle conserve les liens d’invitation dans le fragment. Seule la page de répétition `/dcg-attente` lit la portée `preview`. Le serveur ne reçoit pas les fragments d’adresse. Un échec de lecture n’autorise pas l’entrée. Le verrou porte sur les entrées web du portail et du jeu. Il ne suspend pas les tâches automatiques, les inscriptions configurées par chaîne ni les opérations en cours en base.

Cette configuration est propre à Pages TEST et au Worker de jeu TEST. L’hébergement officiel OVH nécessite un contrôle côté serveur dédié et un réglage de production fermé au départ.

## Répétition de l’ouverture DCG — développement local pour TEST

La [page d’attente](../public/dcg-attente.html) dispose d’une adresse séparée, `/dcg-attente`. La répétition seule ne change pas les accès au portail. Le lien vers la chaîne Twitch de DeadelusTV ne charge pas de lecteur et ne suppose pas que le live a commencé.

Sur Pages TEST, le [script](../public/assets/dcg-attente.js) demande uniquement l’état public de la répétition à `dcg_preview_status`, sans session Viewer. L’horloge du serveur et le temps écoulé dans l’onglet pilotent le décompte. Sans date, la page masque le compteur. À zéro, le compteur reste sur `00:00` et le message « Retrouve l’ouverture officielle en live ! » apparaît au-dessus du bouton Twitch, y compris si on arrive après la date prévue. Seule une réponse explicite et valide avec `scope=preview` et `is_open=true` envoie vers `/#tcg`. Une erreur laisse l’attente en place. Lecture toutes les cinq secondes dans un onglet visible, dix secondes après un échec et au retour sur la page.

La migration de TCG et la rubrique **DCG → Ouverture du portail** du dépôt Administration sont nécessaires pour piloter l’essai. Pour la recette, ouvrir deux aperçus et un portail ordinaire, vérifier l’attente après zéro, annuler puis confirmer le feu vert. Remettre en attente et revisiter le lien de répétition. Les onglets déjà arrivés au portail doivent y rester.

Les [tests de l’aperçu](../scripts/test_dcg_attente.cjs) s’exécutent avec `npm test`. La retenue OVH reste en place. Cette répétition ne protège aucune route de production. Une intervention distincte devra raccorder l’entrée officielle, ses liens directs et la reprise de session avant le lancement.

## Première inscription Viewer sur TEST

Avant la première adhésion, un compte Twitch vérifié peut ouvrir une invitation publique alors que la lecture privée `tcg_portal('memberships', {})` renvoie `42501` avec le message exact `Compte de recette Viewer non admis`. Le [client du portail](../public/modules/dcg/portal-client.js) traite uniquement cette réponse à cette lecture comme une liste vide. Les autres erreurs remontent normalement. Si le serveur renvoie directement une liste vide, le parcours reste identique.

Le [parcours d’invitation](../public/modules/dcg/portal.js) affiche le règlement pour une inscription ouverte. Seul le clic sur « Accepter » demande l’adhésion. Le serveur doit confirmer le compte, le DCG et l’adhésion active avant l’ouverture du profil. Un lien de reprise `#tcg/ouvrir/…` exige toujours une appartenance vérifiée. Les [tests du portail](../scripts/test_dcg_portal.cjs) couvrent le retour Twitch, les liens courts, les anciens liens, l’annuaire et les refus.

## Ouverture du DCG en cas de coupure — 28 décembre 2026

Lors du clic sur une communauté, une panne réseau, un délai dépassé, une limitation temporaire ou une erreur serveur suspend l’ouverture. Aucun transfert au jeu et aucune demande de connexion Twitch ne sont lancés. Un nouveau clic relit la session, vérifie le compte puis confirme la liaison juste avant l’entrée. Un nouveau message remplace le précédent.

Une session absente ou révoquée, un autre compte et des droits insuffisants restent bloquants. Les [tests du portail](../scripts/test_dcg_portal.cjs) couvrent la lecture initiale, le contrôle du compte, la dernière vérification, la reprise et les refus réels. Recharger l’onglet sans action en cours pour utiliser la nouvelle version.

## Vérification du compte et déconnexion — 27 décembre 2026

Le [compte du portail](../public/assets/site-auth.js) indique « Vérification en attente » si la lecture du compte échoue sur le réseau ou si le serveur répond 408, 429 ou 5xx. Les raccourcis protégés et les données de contact restent masqués. La vérification reprend après 2, 5 puis 15 secondes si la page est visible et en ligne. Elle peut aussi reprendre au retour sur la page, au retour du réseau ou par le bouton de vérification. La reprise ne rejoue aucune action de jeu. Une session absente, un refus définitif ou un autre compte invalident l’ancien affichage. Une invitation en attente de vérification garde son lien.

« Déconnecter cette session » demande explicitement la portée locale à Supabase. Les onglets qui partagent cette session sont concernés. Les autres appareils et une connexion indépendante du jeu gardent leur propre session. « Déconnecter partout » requiert une confirmation et une nouvelle comparaison de la session avant la demande globale. Sur un ordinateur partagé, fermer aussi toute session indépendante ou utiliser la sortie globale. Les accès temporaires déjà émis peuvent rester valides jusqu’à leur échéance. Voir les [portées de déconnexion](https://supabase.com/docs/guides/auth/signout).

Le 27 décembre, les erreurs de lecture du compte et les refus de renouvellement ont été observés à des heures différentes. Une déconnexion globale peut rendre un ancien jeton introuvable. Son rôle dans les incidents du live n’est pas établi. Aucun réglage Auth, jeton ou délai de validité modifié.

Les [tests du compte](../scripts/test_site_auth_cache.cjs) couvrent notamment les erreurs temporaires, les refus définitifs, les retours tardifs, les limites de reprise, le changement de compte et les deux portées. Pour vérifier hors live, utiliser deux sessions de test indépendantes, fermer uniquement la première et observer le prochain renouvellement de la seconde. La publication sur TEST passe par la branche `developpement/tcg-attente`. En cas de retour arrière, annuler la PR du portail dans GitHub.

## Retrait du relais du badge Live — 26 décembre 2026

Dans « Mes DCG », le portail demande le statut de chaque communauté à `tcg_portal` avec l’action `live` et son `dcg_id`. Si une lecture échoue, le badge de cette communauté reste masqué. Les autres communautés conservent leur propre statut.

La branche de travail retire la fonction Pages `/api/dcg-live-status` décrite dans l’historique du 25 novembre. Le lecteur Twitch du site conserve sa propre adresse `/api/twitch-status`. Le retrait ne change ni les minuteurs du VPS ni les drops.

En local, la comparaison des routes compilées avec Wrangler 4.151.3 confirme que seule l’ancienne adresse disparaît. Pour ce chemin inconnu, Pages sert l’accueil HTML avec un code HTTP 200, y compris avec le paramètre `broadcaster_id`. Après publication sur TEST, vérifier le contenu de la réponse (absence de données de statut), la lecture par DCG et le lecteur Twitch du site.

## Adresse générique du jeu — 23 décembre 2026

Quand le jeu ne reconnaît aucun compte local et que le joueur ne s’est pas déconnecté volontairement, il ouvre la [page de reprise](../public/dcg-session.html) dans le même onglet. Cette page ne charge pas l’accueil. Le mode d’ouverture initiale est distinct du renouvellement et réservé à la page principale. Il exige l’origine du jeu dans le référent et une seule référence aléatoire d’onglet. Si le navigateur masque le référent, la page propose les deux accès manuels. Aucune destination ni communauté ne peut être imposée par ce lien.

Le [relais](../public/modules/dcg/portal-session.js) relit la session sous verrou, vérifie le compte auprès de Supabase Auth et appelle `tcg_my_dcg_spaces`. Une invitation seule ne suffit pas. Avec un seul DCG actif ou propriétaire, le jeu s’ouvre automatiquement. Avec plusieurs, le joueur choisit et le relais contrôle de nouveau le compte, la session et les appartenances. Une réponse tardive ou un droit retiré ne provoque aucune sélection de remplacement. Le code court éventuel est résolu pour le seul DCG retenu. La liaison et le POST du lot 05 sont ensuite créés comme pour une entrée par le portail.

Sans session, le retour au jeu indépendant est unique. Une panne temporaire autorise deux nouvelles tentatives, le retour en ligne ou un clic. Le joueur peut aussi ouvrir une session indépendante. Seul l’accès temporaire passe dans le POST vers le Worker. Les protections du cookie restent inchangées.

**Ordre de publication sur TEST.** Publier le portail sur `developpement/tcg-attente`, contrôler la page et le script servis, puis publier le jeu. Pour revenir en arrière, retirer d’abord la demande du jeu puis le mode d’ouverture initiale du portail, via GitHub. Les anciennes liaisons et les invitations ne dépendent pas de cette extension. [Tests du relais](../scripts/test_portal_session_resume.cjs).

## Continuité de la session Viewer — 22 décembre 2026

Le portail garde la responsabilité du renouvellement Supabase. L’ouverture directe du lot 05 reste un POST vers le Worker dans le même onglet. Chaque sélection crée une liaison distincte, y compris si un onglet a été dupliqué. Le stockage de l’onglet contient seulement les identifiants de liaison, du compte, de la session et de la communauté avec son code éventuel.

Le [relais de reprise](../public/dcg-session.html) ne charge aucun écran du portail. Son [script](../public/modules/dcg/portal-session.js) n’utilise le SDK que sur l’origine TEST attendue, sans accepter de résultat OAuth dans l’adresse. Le SDK relit la session persistante et peut la renouveler sous son verrou. Un verrou complémentaire coordonne les onglets du relais lorsque le navigateur le permet. Si le temps restant est inférieur à une minute après lecture, le relais demande explicitement le renouvellement. Il contrôle ensuite le compte avec [getUser](https://supabase.com/docs/reference/javascript/auth-getuser), la stabilité de la session et sa date de fin avant tout retour au jeu.

- En cadre invisible, l’origine, la fenêtre parente, la liaison et la demande sont contrôlées. Seul le jeu TEST reçoit l’accès bref par message. Un cadre sans liaison ne reçoit rien de confidentiel.
- Si le navigateur isole les données du portail ou refuse les verrous, le jeu passe automatiquement par la même page dans l’onglet principal. Le retour utilise le formulaire du lot 05 et la redirection du Worker. La politique de référent fournit uniquement l’origine nécessaire au contrôle du POST. Le jeu rétablit les filtres autorisés après vérification. La page du jeu est rechargée sur ce parcours. Les brouillons non enregistrés ne sont pas garantis.
- Un refus définitif propose le retour à l’écran demandé via le portail. Une panne temporaire déclenche au plus deux nouvelles tentatives sur la page du relais, puis un bouton ou le retour du réseau permettent de réessayer. Les parcours intégrés existants distinguent aussi un contrôle temporairement indisponible d’une fin de session.
- Aucun jeton dans le lien, les traces ou les messages d’erreur. Le jeu ne reçoit jamais le jeton de renouvellement. Aucun changement de réglage Auth, de droit, de règle métier ou de schéma.

Publier d’abord cette version depuis GitHub vers `developpement/tcg-attente`. Vérifier la page, ses en-têtes et le script avant de publier le jeu depuis le dépôt TCG. Pour revenir en arrière, rétablir d’abord le jeu par PR puis garder le relais disponible pour les onglets qui utilisent encore le nouveau jeu. Rétablir ensuite le portail si nécessaire. Ne pas révoquer les sessions. Les onglets entrés avec l’ancien portail peuvent nécessiter une nouvelle ouverture du DCG.

Les 258 tests du portail ont réussi localement. Deux DCG et trois rotations ont été simulés dans Chrome et Brave sur ordinateur et avec un affichage mobile simulé. Le contrôle naturel d’une session Twitch sur TEST et les appareils physiques restent à vérifier.

## Navigation directe du DCG et reprise de page — 19 décembre 2026

**Développé et testé en local** sur `codex/dcg-navigation-03` depuis `42a95f7`. Cette branche du portail accompagne `codex/boosters-finition-03` dans le dépôt TCG. Elle reprend le périmètre commun du chantier d’ouverture en nouvel onglet. L’archive préparatoire de ce chantier ne doit pas être superposée à ces modifications.

- Le script `portal-entry.js` s’exécute avant le premier affichage. Pour les adresses de jeu, de reprise et d’invitation, il réserve l’écran au chargement du DCG. Le contenu normal réapparaît si une connexion, une confirmation ou un message d’erreur est nécessaire.
- La route `#tcg/jeu` réutilise le contexte de l’entrée d’historique de l’onglet, après vérification de l’identité et de la session. Elle ne lance pas en parallèle le chargement de l’accueil. Une session expirée ou différente empêche la restauration.
- Le portail contrôle la communauté et les appartenances du compte avant d’ouvrir automatiquement une destination autorisée. Un ancien lien UUID doit correspondre à une appartenance du joueur. Les liens de droit d’entrée et les boosters communs susceptibles d’être consommés gardent leurs confirmations. Le lien « Mon DCG » prend en charge les nouveaux onglets.
- 120 tests ciblés du portail réussis. Dans Chrome, la reprise et la navigation entre six pages ont été vérifiées avec le jeu local, sur deux origines et deux DCG fictifs à 1 440 et 390 px. Aucun live ni changement de données sur TEST. L’utilisatrice a validé l’aperçu local et autorisé la publication coordonnée sur TEST le 19 décembre 2026.

## Publication TEST — 30 novembre 2026

La PR site #64 a été fusionnée à `ee3b9d7`. Pages a compilé les Functions et publié `021f11a1` sur l’adresse habituelle du portail. Les sept ressources du portail vérifiées correspondent au commit GitHub. Le site officiel OVH sert toujours `a289b94e`, avec l’accueil et le script Auth identiques aux références. [Build Pages](https://dash.cloudflare.com/77dd950592901663e98524c83744b26f/pages/view/deadelustv/021f11a1-f2c1-4210-bc4e-df515861e538)

La reprise locale sur `codex/attenteplus-test-publication` part de `8e19997`. Elle applique les neuf chemins de la PR #64 et ajoute le présent bilan dans la documentation déjà concernée. Les fichiers propres à `attenteplus` restent identiques à leur version de branche, dont l’accueil, le composant de connexion et les styles du portail. Les 103 tests, le contrôle statique, l’installation npm hors ligne avec `CF_PAGES=1` et le build Wrangler 3.114.17 passent. La compilation conserve le relais live et le garde OVH refuse toujours `--publication`. La PR #65 a ensuite intégré ce correctif dans `attenteplus` au commit `f458610`.

Les environnements TEST sont déployables pendant le développement. Les bugs visuels ou fonctionnels, fonctionnalités incomplètes, API temporairement indisponibles et catalogues vides peuvent être constatés sur TEST. Toute future retenue de publication doit expliquer le risque concret qu’elle prévient pour les données, la sécurité ou la production.

Sur `developpement/tcg-attente`, la correction publiée retire la sentinelle Functions et les hooks npm de publication TEST. Les dépendances de test et le relais live Pages restent en place. Le workflow OVH reste réservé à `main` et l’appel explicite `node scripts/hold-dcg-portal-publication.cjs --publication` dans les sources du portail continue de bloquer une livraison OVH de ces sources.

`attenteplus` est une branche d’aperçu du même projet Pages. Le build hébergé `aad60b1a` sur `8e19997` échoue sur l’ancienne sentinelle. Ce résultat est antérieur à la fusion de la PR #65.

Qualification locale sur `codex/portal-test-publication`, depuis `19139d5`. `npm ci` avec `CF_PAGES=1`, 103 tests et le contrôle statique réussis. Wrangler 3.114.17 compile la seule route `/api/dcg-live-status`. Le script OVH répond toujours avec l’échec attendu pour `--publication`. Les tests historiques des sauvegardes OVH s’arrêtent sur le poste Windows au moment de créer leurs liens symboliques temporaires. Le workflow OVH et son code de sauvegarde restent inchangés.

### Phasmophobia V2

Le build réussi de `20e39b2` sur `developpement/phasmo-v2` est classé **Production** dans l’historique Pages du 3 novembre. Ses quatre ressources vérifiées sont servies à l’URL du déploiement. Cet ancien build de production ne met pas à jour l’alias d’aperçu de branche. L’alias historique sert le script News d’une version antérieure et renvoie l’accueil pour les deux chemins du Carnet contrôlés.

Avec la configuration actuelle, la branche Phasmophobia V2 bénéficie des aperçus automatiques hors production. Au prochain push de développement, vérifier le commit dans le build **Preview**, puis comparer les ressources du lien de déploiement et de l’alias de branche. Pour consulter `20e39b2` dès maintenant, utiliser le lien du déploiement. L’Edge officielle, ses origines autorisées et le workflow de livraison désactivé restent indépendants de ces aperçus. [Build V2](https://dash.cloudflare.com/77dd950592901663e98524c83744b26f/pages/view/deadelustv/b5f7c181-e257-4cb3-aa3e-954ea97af846) · [Déploiement V2 vérifié](https://b5f7c181.deadelustv.pages.dev/) · [Alias Pages](https://developers.cloudflare.com/pages/configuration/preview-deployments/#preview-aliases)

Les sections suivantes conservent l’historique des retenues et des qualifications.

## Correction CI du bloc 3 — 27 novembre 2026

Sources initiales publiées dans la PR #56 vers developpement/tcg-attente, commit 963b0fb ; correctifs actuels locaux seulement. Le workflow Contact installe désormais les dépendances du lockfile racine avant les tests ; 33 tests puis 9 tests du centre d'accès réussissent dans une copie vierge sans NODE_PATH. Version jsdom inchangée, aucune assertion affaiblie.

Le déploiement Preview 78772861 a été publié malgré preinstall : build command None, root /, output /public, aucune installation npm ; compilation directe des Functions avec Wrangler 3.114.17. La retenue initiale du portail était donc insuffisante pour ce pipeline. functions/api/dcg-publication-hold.js ajoute un import volontairement non résolu DCG_PORTAL_PUBLICATION_HOLD : refus à la compilation, sans middleware actif ni remplacement de runtime. Ne pas créer son import, l'externaliser ou contourner le bundler ; supprimer la sentinelle entière seulement lors de la bascule explicitement approuvée, avec les autres gardes conservés.

Qualification locale sur le même Wrangler : Functions sans sentinelle compilées ; avec sentinelle code 1, marqueur exact, aucun worker produit, sur les contextes de PR, developpement/tcg-attente et main. Huit tests transport/broker/retenues passent. Le refus hébergé doit encore être observé après publication autorisée du correctif ; aucune configuration ou suppression Cloudflare exécutée. L'aperçu 963b0fb déjà créé n'est pas retiré par ce correctif local.

Le portail habituel reste 8127487b / 07f3b91 ; site principal et TCG restent inchangés selon les dix empreintes HTTP du 27 novembre 02:30:49 UTC. Autres modules et services non modifiés. Main/OVH du site conservé ; la PR ne vise pas main. Référence coordonnée : TCG/docs/DCG_BLOCK3_PORTAL.md et docs/manifests/DCG_BLOCK3_PORTAL.json, qui recense maintenant le périmètre depuis les bases Git même après publication des premiers commits. Les sections antérieures ci-dessous sont des historiques datés.

## Avenant bloc 3 — 27 novembre 2026

État actuel : développé et testé localement sur codex/dcg-block3-portal, base 07f3b91 de origin/developpement/tcg-attente. Aucun déploiement, aucune modification de l'instance TEST. Les paragraphes anciens du portail mono-DCG sont conservés plus bas comme historique.

La configuration ne contient plus d'entrée DeadelusTV comme DCG de secours. Mes DCG lit les appartenances du Viewer et les propriétés vérifiées ; l'annuaire lit un registre public activé volontairement par chaque propriétaire. Recherche, stocks, niveau et live sont liés au UUID du DCG et à sa propre connexion Twitch. Données indisponibles honnêtes, pas d'API centrale de repli. L'inscription publique à une communauté résout l'invitation côté serveur et conserve les contrôles d'acceptation/version du règlement ; aucune nouvelle admission Streamer publique.

Le profil et le Pass gardent leurs composants et animations, avec les nouveaux contrats serveur. Le broker partagé avec TCG ouvre le jeu par DCG en conservant la session du portail : seul un access token en mémoire est transmis à une fenêtre et une origine exactes, avec vérification acteur/session/nonce/DCG. Aucun refresh token transféré ou stocké dans le jeu. F5, navigation, renouvellement et changement de compte qualifiés. Si le navigateur perd opener au retour Twitch, fermeture sûre et réouverture depuis le portail ; la recette OAuth hébergée n'est pas réalisée.

Collections communes, boutique et votes sont développés dans cette intervention sur décision explicite. Offres centrales configurées par Admin, quantité et portefeuille DCG choisis sans cumul ; achat/ouverture avec reçus idempotents, lecteur TCG existant, finition normale sans FIRST et zéro XP. Exemplaires communs échangés à rareté égale, sans marché/enchère/évolution. Vote unique définitif par propriétaire Streamer vérifié ; résultats Admin et aucune publication automatique du gagnant. Prix, pools et scrutins des tests sont fictifs, aucun contenu réel configuré. Les éditeurs existants de collections/cartes sont accessibles en contexte central explicite, indépendamment de la sélection mémorisée d'un DCG.

Qualification : 87 tests portail/UI, SQL jetable et vrais rôles PostgreSQL avec safeupdate côté TCG ; deux propriétaires sans Admin, Viewers partagé/distincts, Helper A, Admin indépendant. Recette ordinateur, Pass J1 dans A/B sans double crédit, achat dans B seulement, lecture commune, vote définitif et édition centrale, galerie/provenance ; boutique et galerie dans un cadre de viewport réel 320 px sans débordement horizontal. Les preuves détaillées et le manifeste coordonné sont dans TCG/docs/DCG_BLOCK3_PORTAL.md et TCG/docs/manifests/DCG_BLOCK3_PORTAL.json.

Publication retenue : DCG_PORTAL_PUBLICATION_HOLD en preinstall racine/public pour Cloudflare et garde avant OVH. TCG conserve DCG_STREAMER_VIEWER_PUBLICATION_HOLD ; le refus post-fusion #290 a été observé, ancienne version TCG 8a8e2a5 conservée. Les deux retenues doivent être conservées jusqu'à installation B2/B3, qualification hébergée, reset ciblé approuvé puis bascule GitHub autorisée. Aucun mécanisme automatique d'installation SQL/Edge. Main/OVH du site général ne doit pas recevoir une fusion aveugle de toute la branche portail.

Restent : contenus/tarifs/dates réels approuvés, installation serveur TEST et transports, contrôle retour OAuth réel lors d'une intervention autorisée, volumétrie publique, inventaire/reset précis et bascule coordonnée. Le soutien payant reste indisponible. Cette liste ne masque aucun écran boutique/vote derrière un simple raccordement.

# Portail DCG — structure sur la branche de test, 5 novembre 2026

Ajout préparé le 9 novembre : [niveau général du Pass XP](dcg-xp-pass.md), avec récompenses au clic dans chaque DCG rejoint. Le Pass de connexion reste distinct.

Destination confirmée par Yekelle : dépôt `DeadelusTV/deadelusTV`, branche `developpement/tcg-attente`. Yekelle a terminé son alignement avec `main` avant l’intégration. Base contrôlée : `0e10a9da6d83902c779a86438bac20ede5539baa`. Aucun changement n’est fusionné sur `main` et aucun déploiement OVH n’est demandé.

## Parcours préparés

| Adresse sur un aperçu de cette branche | Contenu |
| --- | --- |
| `#tcg` | Accueil DCG commun, Mes DCG personnels, recherche globale en fenêtre flottante, découverte aléatoire en carrousel, raccourci DeadelusTV et dix losanges de progression du Pass |
| `#tcg/regles` | Présentation des règles actuelles du jeu |
| `#tcg/mon-compte` | Accueil du profil et détails du Pass quotidien |
| `#tcg/mon-compte/constellations` | Mes constellations, affichage par DCG et constellations communes |
| `#tcg/mon-compte/cartes` | Mes constellations, Constellation compacte des cartes possédées et aperçu en lecture seule |
| `#tcg/collections-communes` | Boutique à venir ; Phasmophobia et Valorant présentées comme collections envisagées |

L'onglet Connexion Pass est retiré du menu. Les anciens liens `#tcg/connexion-pass` reviennent à `#tcg` ; les détails du Pass restent dans Mon compte.

L’entrée du menu et les accès de l’accueil portent le libellé **DCG**. Les sous-pages restent dans la rubrique TCG du routeur existant ; les anciennes adresses `#tcg` continuent de fonctionner. Aucun routage serveur `/tcg` ou `/tcg/<streamer>` n’est activé par ce lot.

Cliquer sur le logo DeadelusTV ou son bouton dans le carrousel ou sa carte dans Mes DCG ouvre le jeu existant : `https://tcg.yekelle-boulet.workers.dev/#/boosters`. Son adresse est centralisée dans `public/modules/dcg/config.js`. Le jeu est un lien, sans iframe ni copie de ses clients ou fonctions de jeu dans le site principal.

Le déplacement de Boosters en premier dans le menu du jeu reste préparé dans le projet distinct `Yekelle/TCG` avec ses tests. Il n’est pas publié par cette modification du portail. L’inventaire transversal, les achats communs et le Pass ne sont pas activés ici. La boutique future débitera un seul solde d’Alkahests choisi par le joueur, sans addition des portefeuilles ; le dos reste commun à la collection.

## Intégration

- `public/modules/dcg/portal.js` : écrans communs, Mes DCG et carrousel de découverte ; seul DeadelusTV est raccordé.
- `public/modules/dcg/portal.css` : styles tous limités à `#page-tcg`, adaptation mobile et mouvements réduits.
- `public/modules/dcg/config.js` : adresse du jeu, liste des DCG raccordés et réglages de découverte, sans secret.
- `public/index.html` : contenu de la seule rubrique d’attente remplacé et chargement des fichiers du module ; logo du site réutilisé.
- `public/assets/app.js` : reconnaissance de `tcg/...`, montage et annulation du module ; autres répartitions de routes conservées.

Mon compte réutilise `DEADELUSTV_AUTH` et sa session existante. Le module ne crée pas de second client Supabase, ne reçoit pas de jeton via URL et n’attribue aucun rôle à partir du pseudo. Une déconnexion ou un changement de route invalide les réponses en attente ; les textes personnels sont échappés. Le Pass XP ajoute les lectures et récupérations décrites dans son guide ; les achats, ouvertures de boosters et lancements restent dans les jeux.

Le Pass quotidien est préparé séparément dans `docs/connexion-pass.md` ; seule une visite connectée du site DeadelusTV peut enregistrer sa présence. L'organisation du profil et la consultation des cartes sont décrites dans [Profil du portail DCG](dcg-profile.md).

## Vérifications

Commande sans dépendance ni réseau :

```sh
node --test scripts/test_dcg_portal.cjs scripts/test_frontend_consent.cjs scripts/test_twitch_floating.cjs
```

**29 tests réussis**, dont dix nouveaux scénarios du portail et du routeur réel. Un contrôle local supplémentaire sur le DOM complet vérifie les liens, sous-pages, recherche, connexion/déconnexion simulée, absence d’identifiants répétés et analyse de la feuille CSS. Les ressources référencées sont contrôlées contre l’arbre de la base GitHub et les nouveaux fichiers.

Le workflow `check-dcg-portal.yml` exécute les contrôles statiques, la syntaxe et ces tests sur la branche de test et les PR concernées. Le workflow OVH existant n’est pas modifié : seule `main` peut y être déployée. Une branche GitHub ne fournit pas à elle seule un aperçu public.

Limites : pas de nouvelle recette visuelle dans un navigateur, pas de migration ni de mutation distante de données de jeu, pas de publication du portail ou du jeu. Les 713 tests précédemment annoncés concernaient la préparation distincte du projet TCG et ne constituent pas le nombre de tests de cette intégration au site principal.

## Recette de l’aperçu de branche

Ouvrir `#tcg`, vérifier le logo et l’annuaire, ouvrir la recherche et trouver DeadelusTV, y compris avant inscription, parcourir les quatre entrées du menu commun, vérifier le retour de l'ancien lien `#tcg/connexion-pass` vers l'accueil DCG, se connecter puis se déconnecter dans Mon compte. Le logo mène aux boosters Workers actuels. Vérifier ensuite les retours vers l’accueil principal, Phasmophobia, Crew et Pavillon Noir, ainsi que l’affichage sur téléphone. Aucun TCG ne doit être lancé pour cette recette du portail.


## Accueil personnel et découverte — 5 novembre 2026

La première zone devient **Mes DCG**. Elle garde les cartes de présentation, mais affiche uniquement le DCG auquel le joueur est inscrit. Sans connexion Twitch, elle propose de se connecter ; sans inscription, elle affiche un état vide. La consultation n’inscrit personne et ne crée ni carte, ni booster, ni compteur. Une carte Viewer n’est pas nécessaire pour apparaître ici.

Le portail réutilise le client `DEADELUSTV_AUTH`. Il vérifie l’utilisateur avec `getUser()`, puis lit uniquement `tcg_accounts.user_id`, filtré par l’identifiant de cet utilisateur et protégé par les RLS existantes. Même un administrateur n’effectue pas de lecture des comptes des autres joueurs. Le serveur actuel est encore limité à DeadelusTV : `accountSpaceId` relie explicitement cette inscription à son seul DCG. Le raccordement de plusieurs communautés nécessitera la séparation serveur et un annuaire d’inscriptions par streamer, pas la réutilisation de cette inscription pour tous.

Sous **Mes DCG**, le bandeau appelle `tcg_portal_discovery()` avec le client Supabase du site, y compris pour un visiteur déconnecté. La base tire au hasard jusqu’à 19 autres streamers puis ajoute DeadelusTV (ID Twitch `99977368`) en dernier. Le résultat est conservé pendant la visite. Chaque pastille affiche la photo et le pseudo Twitch lus dans `tcg_viewers` et pointe sur l’URL publique du deck.

Pour apparaître dans le bandeau, une chaîne doit avoir une collection publiée et non archivée, un profil Twitch avec photo et une URL HTTPS dans `tcg_private.creator_channels.portal_deck_url`. Renseigner cette URL lorsqu'un deck obtient son adresse publique. La migration `20261123000153_tcg_portal_discovery.sql` renseigne celle de DeadelusTV. Pendant le chargement ou en cas d’échec, le site affiche sa pastille de secours.

La lecture publique du bandeau est indépendante de la recherche et de **Mes DCG**. Elle remplace seulement le contenu du bandeau et préserve le Connexion Pass, les données du joueur et le champ de recherche.

## Recherche de streamers en fenêtre flottante

Le bouton **Rechercher un streamer**, à côté de Mes DCG, ouvre une fenêtre modale. La saisie et tous les résultats restent dans cette fenêtre. Elle recherche dans l’intégralité des DCG raccordés, y compris ceux que le joueur n’a pas encore rejoints et ceux absents du tirage de vingt du carrousel. Elle est accessible sans connexion Twitch. Aucun compte de jeu n’est créé en ouvrant la fenêtre ou en effectuant une recherche.

Les résultats sont triés par pseudo, avec la PP et un lien vers les Boosters du streamer. La recherche ignore la casse et les accents. Mes DCG conserve sa liste personnelle sans être filtrée par cette saisie. La fermeture est possible avec la croix, Échap ou le fond extérieur ; le focus revient au bouton d’ouverture. Quitter le portail ferme la fenêtre. Les changements de compte et les rafraîchissements des inscriptions conservent la recherche publique en cours.

Les 24 scénarios du portail couvrent également les résultats hors carrousel, les visiteurs anonymes, la fermeture et le retour du focus, la navigation et l’échappement des noms de streamers.

## Niveau dans Mes DCG

Chaque encart personnel remplace la flèche de droite par le médaillon du niveau local, avec l’anneau de progression et le décor XP existants. Le médaillon reste une information dans le lien vers le DCG ; aucune commande de récupération n’est imbriquée dans ce lien. Le niveau général conserve son médaillon distinct dans l’en-tête.

Après vérification de l’utilisateur et de son inscription, le lecteur actuel consulte `tcg_my_xp` sans paramètre, puis vérifie le périmètre streamer et la chaîne `accountBroadcasterId`. Il concerne uniquement le DCG actuellement raccordé, DeadelusTV. Les autres lecteurs seront raccordés avec leurs DCG. Un échec laisse le lien disponible et montre un tiret, jamais un niveau zéro inventé. Les réponses après changement de compte ou de page sont ignorées ; le retour sur la fenêtre relit la progression.

## Réserves et réception des gains sur l’accueil

Le bas de chaque encart personnel affiche « Boosters : … » et « Alkahests : … ». Le lecteur raccordé reprend `tcg_my_boosters({p_offset:0})`, comme la navigation du jeu : champ `available` pour les boosters à ouvrir, `shop.dust.balance` pour le solde. Cette RPC existante actualise aussi les réserves arrivées à échéance selon les règles du DCG ; elle ne choisit ni bénéficiaire ni gain. Le périmètre streamer, la chaîne et les entiers sûrs sont vérifiés avant affichage. Les soldes restent séparés entre DCG.

Sur l’accueil, chaque DCG ouvert dispose de son propre lecteur de stock. Le portail vérifie les compteurs toutes les 60 secondes lorsque l’onglet est visible. Pendant le masquage, les minuteries de stock et d’XP générale ne déclenchent aucune requête. La même règle vaut pour l’XP générale de « Mon compte ».

Pour chaque composant, `DCGPortal.watchVisibleCounter` lance la lecture dès le premier signal de retour. Pendant les 180 ms suivantes, les autres signaux automatiques proches (`focus`, `visibilitychange`, minuterie) ne la répètent pas. Un nouveau masquage ou une perte de focus réarme immédiatement le lecteur. Aucune réponse n’est mise en cache. Les gains confirmés et les nouvelles tentatives explicites passent directement par le lecteur.

Une réponse antérieure ne peut remplacer une lecture plus récente. Une lecture indisponible n’invente pas de zéro. Le changement de compte et la sortie de la vue détruisent lecteurs et effets. Le DOM des encarts est conservé lorsque seule une valeur change.

Les crédits de niveau général ciblent uniquement les DCG présents dans le reçu serveur. L’icône se dédouble vers les compteurs concernés, puis les encarts brillent brièvement à la réception. Le Pass quotidien utilise la même distribution pour ses gains confirmés ; son service reste en préparation. Aucun vol pour les reçus rejoués, destinataires absents ou mouvement réduit. Dans le profil, l’affichage fixe des gains pendant 1,5 seconde est conservé. Les scénarios à deux destinataires sont vérifiés sur données fictives ; seul DeadelusTV est actuellement raccordé au portail. Aucune migration ni activation du Pass.

## Indicateur « En live » dans Mes DCG — 25 novembre 2026

Cette section décrit la première version du badge, avant le passage à la lecture par DCG.

Le portail affiche uniquement un petit point et le libellé rouge « En live », centrés sous la photo du streamer et au-dessus de la ligne des compteurs. Aucune mention hors direct ni en cas de statut indisponible. Le lien, les autres éléments et l'ordre des DCG restent inchangés. La mise en page et la couleur restent à vérifier sur l'aperçu, notamment sur mobile.

`portal-live.js` lit uniquement les identifiants Twitch des DCG personnels raccordés, par groupes de 100, toutes les 60 secondes pendant la consultation visible de l'accueil et au retour sur l'onglet. Il masque les statuts inconnus, annule les lectures lors d'un changement de compte ou de page et met à jour l'indicateur sans remplacer les compteurs. Le statut ne dépend ni du compte Twitch du viewer ni de son éligibilité aux drops.

Sur Cloudflare Pages TEST, `functions/api/dcg-live-status.js` relaie la lecture publique GET de `https://www.deadelustv.com/api/twitch-status`, avec cache facultatif de 15 secondes, sans compte joueur, secret ni iframe. Le service historique OVH décrit uniquement DeadelusTV (99977368). Le module peut aussi utiliser ce service même origine comme repli pour cette chaîne uniquement. Les autres identifiants sont inconnus jusqu'au raccordement d'une source de statut serveur multi-chaînes ; l'interface n'invente jamais leur état. Aucun serveur OVH ni Supabase n'est modifié. Le relais est préparé pour un projet Pages dont la racine de build est celle du dépôt. Son fonctionnement réel et la disponibilité de l'API OVH depuis Pages restent à confirmer.

Vérifications locales sur réponses fictives : `node --test scripts/test_portal_live.cjs`. La suite `scripts/test_dcg_portal.cjs` contient un contrôle d'intégration du cycle de vie. La recette connectée live/hors live, l'absence de chevauchement responsive, les tests complets et le déploiement TEST restent à vérifier séparément.

## Retour sur l’onglet « Mes DCG » — 17 décembre 2026

Le portail interroge désormais `tcg_portal` avec l’action `live` pour chaque DCG du compte. Le relais décrit le 25 novembre appartient à l’ancienne architecture. Le portail vérifie que la réponse concerne bien le DCG demandé et sa chaîne Twitch.

Quand l’onglet revient au premier plan, le portail réaffiche immédiatement « En live » si la dernière confirmation est encore valable. Il demande en même temps un nouveau statut. La confirmation reste en mémoire uniquement pour cette page, ce compte et ces communautés. Elle expire deux minutes après la mesure `checked_at`. Si le champ est absent, la limite est de 60 secondes à compter du début de la requête. Changer d’onglet ne prolonge aucun de ces délais.

Une fin de direct, un statut inconnu, une erreur ou une attente de huit secondes sans réponse masque le badge de la chaîne concernée. Les réponses tardives d’une vérification abandonnée sont ignorées. L’affichage ne déclenche aucun gain de présence ni drop manuel.

Pour reproduire le contrôle local, lancer `node --test scripts/test_portal_live.cjs scripts/test_dcg_portal.cjs`. Dans Chrome avec deux DCG fictifs, quitter l’onglet une seconde puis revenir en retardant la réponse de 1,7 seconde. Le badge de la chaîne en direct doit être visible dès le retour et disparaître à réception d’un statut hors ligne. Ce scénario a été vérifié localement.
