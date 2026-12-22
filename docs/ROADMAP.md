## Phasmo V2 et vérification horaire de YouTube — 22 décembre 2026

V2 reprend la [mise à jour du portail TCG attente](https://github.com/DeadelusTV/deadelusTV/pull/170) au [commit c3be917](https://github.com/DeadelusTV/deadelusTV/commit/c3be917732fc36cb35ea820fdaac6d0111a805c9). Le site officiel a reçu ce mécanisme dans la [PR nº 169](https://github.com/DeadelusTV/deadelusTV/pull/169). Le VPS effectue une seule collecte horaire pour les trois sites. Les aperçus Cloudflare lisent les données du site officiel. L’installation et la surveillance restent réservées à `main`.

Le test du déploiement OVH vérifie que la seule différence avec le fichier publié par la PR nº 169 est le blocage de la publication du portail TEST. La navigation, le canal de test des actualités, l’aperçu privé du carnet et le lecteur public restent inchangés. Le lien TikTok continue d’ouvrir le profil de DeadelusTV.

## Phasmo V2 et portail TCG attente — 22 décembre 2026

**Intégration préparée sur `codex/aligner-phasmo-v2-tcg-attente`.** La base V2 [ae7fa14](https://github.com/DeadelusTV/deadelusTV/commit/ae7fa149dc50de2f0603e0c16c1bd41defc855cc) reprend les sources du [portail 46ee71c](https://github.com/DeadelusTV/deadelusTV/commit/46ee71c24afff252bc5849241850318f118607a0). Les PR #163 à #167 de TCG attente sont incluses. La branche cible est `developpement/phasmo-v2`.

- Le compte, le Pass, les DCG, la navigation et le panneau d’administration suivent TCG attente. Le panneau historique reste consultable dans le commit V2 d’origine. Les sources propres à V2, dont les fonctions de gestion des accès et leurs tests, sont conservées. Leur présence dans Git ne prouve pas qu’elles sont déployées ni utilisées.
- Les [actualités de test](phasmo-news-editor.md) utilisent `phasmo_news_drafts` et le canal `preview`. Le lecteur public du carnet reste celui du portail. L’éditeur V2 permet de préparer une copie privée de la révision enregistrée et de la consulter avec un compte habilité. Le lien de connexion du lecteur privé ouvre le portail sur la même adresse V2 afin de retrouver la session Twitch. Les commandes de mise en ligne officielle du carnet ne sont pas proposées sur V2.
- Le brouillon partagé du carnet et les services de compte peuvent être communs avec d’autres environnements. Avant un essai en ligne, vérifier la cible et utiliser des comptes et contenus de test. Aucune migration, exécution SQL ou modification de compte n’est nécessaire pour les tests locaux.
- La livraison manuelle de la fonction du carnet utilise toujours le commit `41edb07` prévu dans le script historique. Le workflow était désactivé lors du contrôle du 20 décembre. Son état est indépendant du fonctionnement du lecteur public.

**Contrôles locaux.** 372 contrôles Node, 19 scénarios de rédaction dans Chrome et cinq tests Python ont réussi. Le refus des comptes fictifs en double est vérifié quel que soit l’emploi des majuscules. Les vérifications à 390 et 1 440 px comprennent la navigation du portail, l’annulation de la publication privée et sa confirmation avec un service simulé. Le contrôle `npm run test:phasmo-v2` compare 202 fichiers de référence, dont neuf comportent des adaptations propres au mode test. Le workflow de contrôle cible les PR et les mises à jour de V2. Une connexion Twitch réelle, les autorisations du serveur distant et la validation utilisateur restent des étapes distinctes.

**Limite du contrôle historique.** Le test de connexion de `test_site_profile_main_scope.cjs` suppose que la fonction s’appelle exactement `signIn()` et compare les sources à la version précédente. Il échoue sur le passage de V2 au portail, dont la fonction reçoit désormais une cible facultative. Le nouveau test V2 simule la connexion Twitch, le retour sur la même origine et la reprise de la rubrique Phasmophobia. Le contrôle historique du retour Crew réussit. Les quatre autres vérifications de cette ancienne livraison sans DCG sont hors périmètre.

## Continuité de session sur tous les DCG — 22 décembre 2026

Le [relais de renouvellement](dcg-portal-structure.md#continuité-de-la-session-viewer--22-décembre-2026) conserve l’ouverture dans le même onglet. Il permet au jeu de reprendre après expiration avec le même compte et les mêmes droits. Tests locaux réussis avec deux communautés fictives. Recette prolongée avec une véritable session sur TEST en attente. La branche de publication est `developpement/tcg-attente`. Le site officiel reste indépendant.

## Intégration de main dans le portail TEST — 20 décembre 2026

**Périmètre de l’intégration.** La branche de travail `codex/integration-main-tcg-attente` part de [TCG attente à 3c0efe0](https://github.com/DeadelusTV/deadelusTV/commit/3c0efe0c3ffb2209927602efaa2a965bc51f2c0d) et reprend [main à f702d80](https://github.com/DeadelusTV/deadelusTV/commit/f702d80beca912c5387a223f77fd5df60aeefe9f). La fusion cible uniquement `developpement/tcg-attente`, avec priorité aux évolutions du portail TEST. La bascule vers le site officiel reste une décision distincte.

- Les mentions légales et la notice de confidentialité reprennent les textes de main. Pavillon Noir conserve la navigation dans le même onglet et reprend le titre « À Saint-Pierre » et la VOD YouTube de la session 05.
- Le menu, les avatars, les demandes, le Pass et les parcours DCG restent ceux de TCG attente. L’éditeur d’actualités Phasmophobia combine la sauvegarde avant navigation du portail avec les corrections de sélection, de mise en forme et de publication de main.
- Les sources des rôles Crew, du relais Discord et des contrôles de publication sont reprises sans intervention sur les serveurs. Le filtre Carnet est présent dans le workflow OVH et le blocage de publication des sources TEST reste actif.

**Vérifications locales.** 349 tests Node réussis sur les suites du portail et des modules, plus les deux contrôles réutilisables de connexion Twitch et du retour Crew. Les quatre autres contrôles de `test_site_profile_main_scope.cjs` décrivent le transfert historique de trois fichiers sur le site sans DCG et ne sont pas applicables à cette intégration. Les 19 scénarios de l’éditeur passent dans Chrome. L’accueil, le menu, Pavillon Noir, les deux pages légales, Phasmophobia et le portail DCG ont été ouverts hors ligne à 1 440 et 390 px.

**Réserve sur les sauvegardes.** Windows refuse les liens symboliques du montage de test. Les 17 contrôles sur fichiers simulés et la restauration Git dans un dépôt jetable ont été vérifiés séparément. Lors d’essais répétés, le rejet d’une archive corrompue a parfois produit `KeyError: 'active_release'` au lieu du type d’erreur attendu. Le programme et les tests de sauvegarde sont identiques sur les deux branches. À confirmer sous Linux avant toute évolution de la publication.

## Ouverture directe du DCG dans le même onglet — 20 décembre 2026

**Lot 05 développé et testé en local**, branche `codex/dcg-navigation-05` depuis `4dfe236`, avec le jeu sur `codex/boosters-finition-05` depuis `80b23ec`. Validation locale acquise et publication sur TEST autorisée. La publication intègre également la PR nº 160 du portail pour le menu « Mon compte » au clic.

« Mes DCG » et « Mon DCG » conduisent à la page Boosters du jeu dans le même onglet. Le même parcours sert aux membres déjà inscrits qui suivent un lien d’entrée vers leurs boosters. Le portail vérifie le compte, la session et le code du DCG avant le POST vers le jeu TEST. Le jeton de renouvellement reste sur le portail. Le règlement des nouveaux joueurs, les confirmations et la préparation Streamer sont conservés.

158 tests ciblés du portail et 97 du jeu réussis. Chrome local couvre le retour navigateur, F5, Ctrl+F5, les filtres, deux communautés et quatre rôles fictifs. Détails et mesures dans `docs/DCG_HEADER_NAVIGATION.md` du dépôt TCG. Vérifier le déploiement du jeu et sa route Worker avant de publier le portail.

## Portail et jeu DCG, Boosters 04d — 19 décembre 2026

**Développé et testé en local**, branche `codex/dcg-communication-04d` depuis `6776580`, avec le jeu `codex/boosters-finition-04d` depuis `1cff29a`. Le lot 04d a été validé en local et sa publication sur TEST a été autorisée.

Le client du portail utilise [le mode HTTP `no-store`](https://developer.mozilla.org/en-US/docs/Web/API/Request/cache#value) uniquement pour les vérifications `GET /auth/v1/user` de son projet. Il envoie au plus deux contrôles à la fois et garde une réponse par demande. Les réponses et les attentes d’une session remplacée sont refusées. Le contrôle de connexion de `tcg_portal` et les vérifications du pont DCG restent en place. Aucun réglage serveur modifié.

192 tests ciblés du portail réussissent, notamment sur les erreurs réseau, HTTP 401, l’annulation, le renouvellement du jeton, la déconnexion et les versions des scripts. Les essais locaux couvrent aussi les deux combinaisons avec une seule des deux applications mise à jour. Les mesures comparatives se trouvent dans `docs/DCG_OPENING_INTEGRATION_V076.md` du dépôt TCG. Reste à vérifier les temps réels et la charge du service d’identité sur TEST après déploiement.

## Menu Mon compte — 19 décembre 2026

**Développé et testé localement** sur `codex/menu-profil-gestion`, depuis `developpement/tcg-attente` (`8bace2c`). Publication sur TEST autorisée le 19 décembre. Vérification avec un compte habilité en attente.

« Mes demandes » reste dans le profil avec le nombre de réponses personnelles non lues. Plusieurs accès ouvrent « Espace de gestion ». Le volet présente uniquement les rubriques autorisées. Un seul accès reste direct et les visiteurs sans droit de gestion ne voient aucun raccourci de gestion.

- **Phasmophobia** regroupe « Actualités » et « Carnet & Tips ».
- **Crew’mong Us** propose « Gestion » ou « Saisie » selon le rôle.
- **Site** propose « Demandes reçues », anciennement « Administration du site ». Le compteur reprend les nouvelles demandes et les réponses des joueurs.

Les deux anciens raccourcis « Connexion Admin dédiée » et « Administration DCG » sont retirés du HTML et du script du compte, ainsi que l’appel à `tcg_is_admin` réservé à leur affichage. La connexion Admin directe reste indépendante. Les droits ne changent pas.

Les tests locaux avec données fictives couvrent notamment les changements de compte et de permissions. Le parcours a été vérifié dans Chrome à la souris, au clavier et en simulation tactile. Après publication sur TEST, vérifier l’absence des deux liens dans le DOM hors connexion et avec un compte habilité, l’accès direct à l’administration dédiée et les deux parcours de demandes.

**28 novembre 2026 — correction P1/P2 Admin qualifiée localement.** La connexion et les outils Admin sont désormais préparés sur une origine dédiée, proposée pour un Worker TEST distinct. Les menus Pages ne transmettent aucune session. Les tests concernés du site et la qualification Chrome multi-origines passent ; détails dans TCG docs/ADMIN_TEST_ORIGIN_ISOLATION.md et manifeste coordonné. Aucun site publié ou réglage distant modifié ; retenues Cloudflare/OVH, session Viewer et autres modules préservés. Les deux droits historiques restent conservés et les deux nouveaux accès ne sont pas déclarés opérationnels.

**27 novembre 2026 — connexion Admin dédiée développée localement, publication retenue.** Page Pages TEST admin/dcg-auth.html, e-mail/mot de passe, confirmation par code, TOTP et statut serveur. Client/stockage/broker Admin distincts du Viewer ; déconnexions indépendantes, F5, réponses tardives et pannes qualifiés. Le mode vue Streamer conserve l’identité Admin sans propriété Twitch. Additif MFA serveur et modèle e-mail TEST préparés dans TCG, aucun réglage distant, attribution ou publication. Deux Admin historiques et anciens raccordements conservés. CI étendue aux tests Admin, assertion de cache du seul broker mise à jour ; autres modules et retenues npm/compilation Pages/OVH intacts. Branche codex/admin-dedicated-auth, destination future developpement/tcg-attente, aucun upstream vers main. Bilan/manifeste coordonnés : docs/ADMIN_TEST_DEDICATED_AUTH.md et docs/manifests/ADMIN_TEST_DEDICATED_AUTH.json dans TCG. Le compte Auth réel de Yekelle n’est pas encore un accès Admin validé ; Deadelus peut suivre ultérieurement. Les états suivants restent l’historique.

**27 novembre 2026 — raccordements de bascule TEST développés localement.** Menu global avatar → Administration DCG, visibilité vérifiée par tcg_is_admin, zéro DCG, broker/session existants conservés. Copie Pages TEST qualifiée par DOM avec deux Admin ; lien masqué sur le vrai domaine www. Nouveau cache site-auth dcg-cutover-1, autres modules préservés. Sept nouveaux scénarios réussis et 22 tests Node ciblés au total (dont le fichier Journal avec ses neuf scénarios internes). TCG : hub central/defaults et choix du nom, admission Viewer serveur préparée dans un additif manuel, texte provisoire à valider ; création après nettoyage sous barrière conservée qualifiée avec deux DCG fictifs. Branche codex/streamer-cutover-connectors, destination future PR developpement/tcg-attente, aucun upstream vers main ou la branche de destination. Les retenues npm/compilation Pages/OVH restent intactes. Aucun changement distant, consentement, publication, activation, commit ou push. Bilan et manifeste coordonnés dans TCG : docs/STREAMER_TEST_CUTOVER_CONNECTORS.md et docs/manifests/STREAMER_TEST_CUTOVER_CONNECTORS.json. Les états suivants restent l’historique.

**27 novembre 2026 — correctifs CI des PR #56 et #291 préparés localement.** Sources B3 initiales publiées, PR non fusionnées. Workflow Contact : dépendances verrouillées avant tests, 33+9 tests réussis dans une copie vierge. Assertion TCG du lecteur dcg-block3-1 corrigée, 101 tests ciblés réussis. Pages avait sauté npm et publié l'aperçu 963b0fb ; nouvelle retenue de compilation qualifiée avec Wrangler 3.114.17, sans configuration distante. Workers TCG refusé sur son marqueur attendu. Versions habituelles inchangées (10 ressources HTTP). Corrections non committées/poussées ; nouveau build Pages à vérifier après publication autorisée, aucune fusion ou installation serveur. Les relevés suivants sont historiques.

## Bloc 3 DCG — développement local du 27 novembre 2026

Le portail est raccordé au registre et aux appartenances multi-DCG : accueil, annuaire/recherche, stocks/live/XP par DCG, profil, inventaire transversal paginé, Pass et navigation authentifiée vers le jeu. Collections communes, boutique avec un portefeuille choisi, échanges à rareté égale et votes sont inclus. Décisions validées : une voix définitive par propriétaire Streamer ; aucune XP sur les boosters communs. Éditeurs centraux existants réutilisés, sans rôle Admin accordé au propriétaire.

Branche codex/dcg-block3-portal, base distante developpement/tcg-attente 07f3b91 ; la branche locale divergente du même ancien nom est préservée. 87 tests portail/interface réussis, recette à deux DCG fictifs et galerie/boutique à 320 px. Développé/testé localement seulement : aucun commit, push ou déploiement. Retenues Cloudflare et OVH préparées pour préserver les versions actuellement servies ; verrou TCG post-PR #290 conservé. Serveur B2/B3 et bascule TEST restent à autoriser, admissions fermées et maintenance non modifiées. Soutien payant indisponible ; aucune publication automatique d'une collection par le vote. Détails : docs/dcg-portal-structure.md et bilan coordonné docs/DCG_BLOCK3_PORTAL.md dans TCG.

Les états du site officiel ci-dessous restent des historiques datés.

# DEADELUSTV — roadmap du site général

Mise à jour : 31 octobre 2026. Les états ci-dessous sont ceux du site principal `DeadelusTV/deadelusTV`. Ils ne remplacent pas les suivis propres au TCG, à Crewmong Us, à Pavillon Noir ou à Bingophobia.

**Branche de test du 5 novembre :** [portail DCG commun](dcg-portal-structure.md) préparé sur `developpement/tcg-attente`, sans publication sur `main`. Les statuts du tableau ci-dessous décrivent le site officiel ; sa page TCG d’attente reste publiée tant que ce lot de test n’est pas retenu.

| Sujet | État | Portée et limites |
| --- | --- | --- |
| Site principal sur OVH | Publié | Déployé depuis `main` ; conserver l'accueil et les corrections existantes. |
| Accueil : Twitch, YouTube, TikTok et navigation | Publié | Le lecteur Twitch et son écran hors ligne néon restent sur le code officiel actuel ; TikTok est un lien illustratif. |
| Dernière vidéo YouTube | Automatisation horaire | [Installation et contrôle via GitHub](../README.md#exploitation-de-la-tâche-horaire). Après activation, le VPS vérifie à la minute 17. GitHub surveille le dernier succès et peut prendre le relais. TikTok reste en attente de configuration par Deadelus. |
| Phasmophobia V2 : présentation, galerie Shorts, visuel de carnet | Publié | Version validée par Deadelus, intégration ciblée du 25/10/2026. |
| News Phasmophobia et éditeur privé | **Terminé, validé — maintenance** | Validation officielle confirmée par Yekelle le 28/10/2026 après retour de Mattarix ; mise en page publique validée. Suite : bugs remontés ou suggestions d’amélioration.  Gestion des articles en français via Twitch OAuth + permissions RLS ; brouillons, images animées, YouTube/Shorts, aperçus, publication/retrait. [Documentation](phasmo-news-editor.md). |
| Séparation éditoriale preview / production | **En place** | `phasmo_news_drafts` côté dev, `phasmo_news_drafts_production` côté main ; `phasmo_news_articles` filtré par `stage` et `status`. Aucun transfert de brouillons de test. |
| TCG : page « À venir » | Publié | Univers TCG annoncé sans dévoiler les mécaniques ; site de jeu TCG distinct et encore en développement. |
| Actualisation automatique des Shorts Phasmo | Publiée, première exécution réussie | YouTube Data API v3, secret `YOUTUBE_API_KEY`, quatre vérifications quotidiennes prévues ; premier transfert OVH réussi (run `40218578291`). Suivi des prochains déclenchements à poursuivre. |
| Livre interactif Phasmo V7 | Interface validée ; code livré | Éditeur, listes libres, zoom et lecteur officiel ; départ vierge demandé, brouillon actif révision 14. Contenu non publié, verrou conservé. |
| Compte Twitch commun et Crew | Code intégré | Menu partagé News/carnet/Crew, droits existants conservés ; associations et écritures Admin/Helper réelles à confirmer. |
| Pages légales | Textes intégrés autorisés pour publication | Mentions, confidentialité/cookies et CGU sans note de relecture ; CGV masquées. |
| Crewmong Us et Pavillon Noir | Intégrations existantes | Préserver leurs pages, données et décisions ; revue des chantiers séparément. |
| Démo temporaire Cloudflare | Présentation validée, conservée | `preview/presentation-deadelus` ; elle peut être supprimée ultérieurement sans toucher à `main`. |
| Webhook Discord des futures news Phasmo | Idée à étudier | Non développé, pas de publication automatique actuellement. |

## Règles de livraison

1. Toujours partir du `main` réel avant d'intégrer une rubrique. Ne pas remplacer ses corrections par les anciens fichiers d'une démo.
2. Transférer uniquement les sections, styles, scripts et médias validés ; éviter les fusions globales des branches de travail.
3. Un workflow de synchronisation doit préserver les dernières métadonnées correctes lorsqu'une API est indisponible ; ne jamais placer de secret côté navigateur.
4. Documenter séparément les fonctionnalités *envisagées*, *développées*, *validées* et *publiées*.
5. Vérifier l'exécution GitHub Actions et le rendu du site après un push sur `main`, puis mettre à jour le suivi.

## Références

- [README du site général](../README.md)
- [Intégration Crewmong Us](crewmongus-integration.md)
- [Intégration Pavillon Noir](pavillon-noir-integration.md)
- Document transversal Google Drive « DEADELUSTV - Banque d'idées et projets futurs » pour les pistes transversales et décisions datées.

## Documentation News / éditeur privé

- [Guide technique et décisionnel](phasmo-news-editor.md)
- [Documentation complète sur Drive](https://docs.google.com/document/d/1vqHaregg5l-UjjADw3qtzpt79vX0nfxGjt9LFng2kvI/edit)
- Le Livre de preuves interactif reste un chantier indépendant de la livraison du blog.
