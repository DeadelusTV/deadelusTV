## Fond étoilé V6 du site, du portail et du jeu — 28 décembre 2026

**Réglage « Franc » validé par Yekelle le 28 décembre 2026 pour TEST uniquement.** Après la première publication de la V6 (éclat 22, cinq étoiles maximum), Yekelle a retenu un éclat de 48 et jusqu’à six scintillements simultanés sur le site, le portail et le jeu. Les scintillements restent alignés sur l’image de 1 650 × 1 000 px. La première comète passe après cinq secondes, puis les suivantes à intervalles de 20 à 40 secondes. Le ciel reste fixe si le navigateur demande de réduire les animations.

La comparaison hors ligne couvre huit pages sur ordinateur et mobile avec des données fictives. Les 322 tests du portail et les 128 tests ciblés du jeu passent en local, ainsi que 69 contrôles supplémentaires de la boutique et des fenêtres du jeu. L’intégration du fond conserve les fichiers de la boutique et leurs références dans la page.

## Portail DCG — finitions du lot 04 du 27 décembre 2026

**Lot 04 validé par l’utilisatrice le 27 décembre 2026 avec la barre sociale compacte sur mobile. Intégration autorisée pour TEST.** L’accès streamer du Viewer connecté se trouve dans « Mon compte ». Le propriétaire retrouve la préparation depuis « Mes DCG » avant le lancement. L’accueil, les statistiques, l’XP et les collections distinguent les données absentes des erreurs. Le joueur peut reprendre sa recherche quand les inscriptions sont fermées. Les échanges nécessitent une carte disponible. Les portefeuilles restent séparés.

Les titres du portail DCG perdent leur point final. Les textes du Pass, les exemplaires des constellations et l’aide pour les liens de capture ou de vidéo ont été revus. La FAQ et les encarts de soutien ne présentent plus une page de remerciements indisponible comme un avantage acquis. La phrase personnelle de Deadelus conserve sa formulation avec le sigle DCG. Les CGU et CGV restent confiées à Deadelus.

Dans « Mon compte », la case « Autoriser les effets visuels de mon soutien » est cochée par défaut. Un joueur qui a choisi de masquer les effets retrouve la case décochée à la réouverture du profil. La commande de visibilité du relais et le correctif SQL qui lit ce choix sont préparés séparément dans TCG. Aucun paiement, abonnement, droit ni bonus modifié. Avant une éventuelle publication du portail, vérifier la compatibilité du relais et de la lecture côté jeu, ainsi que l’ouverture de `#/constellation` avec compatibilité `#/catalogue`.

Les 301 tests du portail passent. Les essais Chrome avec profils fictifs couvrent les largeurs de 320 à 1 440 px et un zoom simulé. Sur le portail DCG, les cinq raccourcis tiennent désormais sur une ligne de 66 px jusqu’à 900 px de large, hors marge de sécurité du téléphone. La barre latérale sur ordinateur et les autres univers gardent leur présentation. Pas de modification de la frise, du retrait des récompenses, des statistiques ou des créations graphiques.

**Préparation de TEST.** Simulation locale avec [la correction de vérification des sessions du portail nº 175](https://github.com/DeadelusTV/deadelusTV/pull/175) et [la déconnexion ciblée du jeu nº 530](https://github.com/DeadelusTV/TCG/pull/530). Après résolution dans les copies d’essai, 315 tests passent côté portail et 624 côté jeu. Le jeu conserve les 17 cas ignorés et les 5 échecs de fusion déjà observés. Les résolutions ont été reprises sur les branches dédiées. Préserver les travaux boutique sur `public/game.js` et `public/index.html`. La préférence de visibilité dépend du correctif SQL testé en local et du relais du jeu. L’utilisatrice a autorisé la publication via GitHub sur TEST ainsi que le seul correctif SQL de visibilité. Le site officiel reste hors périmètre.

## Portail DCG — règles et FAQ du 27 décembre 2026

**Lot 02 développé en local.** La première carte propose la connexion Twitch ou le retour à « Mes DCG » selon la session. Les quatre cartes après « Connexion » ouvrent la recherche de streamers. « Ta propre carte » mène au profil du membre dans le DCG choisi. Les nouveaux joueurs passent toujours par le règlement. Avant lancement, le Viewer peut ouvrir son profil et le propriétaire conserve la préparation du DCG.

**Lot 03 développé en local pour les points validés.** La FAQ distingue les boosters automatiques, la présence Twitch et les drops manuels. Les quotas dépendent du DCG. Seul le Sub de la chaîne qui distribue le drop donne droit à son multiplicateur. Le soutien PayPal de 1 € par mois ou le Sub de DeadelusTV double les récompenses du Connexion Pass commun aux DCG éligibles, du jour 1 au jour 10, dans la limite de ×2. La journée commence à 2 h, heure de Paris. La carte Viewer reste facultative.

La FAQ compte huit rubriques. Les explications validées sur les Alkahests et les collections communes précisent la dissolution définitive, le paiement avec un seul portefeuille et les échanges à rareté égale. Le prix de 100 Alkahests sert uniquement d’exemple. « Connexion Pass » ouvre le détail dans « Mon compte » et « Collections communes » ouvre la rubrique du portail dans le même onglet.

Les 293 tests locaux passent. Contrôles dans Chrome avec des comptes fictifs, de 320 à 1 440 px. Les deux nouveaux liens et le retour à la FAQ ont été vérifiés à la souris et au clavier. Lots 02 et 03 validés par l’utilisatrice le 27 décembre 2026 sur les aperçus locaux. Prochaine étape, le lot 04 consacré aux finitions et à la cohérence du portail. La phrase sur les combats et les nouveautés est conservée. Aucun changement de paiement, de base de données ou de texte juridique. Aucun commit ni déploiement sur TEST.

## Portail DCG — audit du 27 décembre 2026

**Lot 01 terminé.** Les dix ressources contrôlées sur TEST correspondent à [la version 511c1a6](https://github.com/DeadelusTV/deadelusTV/commit/511c1a667ddf03e370a7df70818b2d9fc813b984). Les 246 tests ciblés réussissent. Les essais locaux dans Chrome à 320, 390, 768 et 1 440 px utilisent des comptes fictifs. L’audit ne modifie ni le portail ni les textes juridiques.

- **Lot 02 à développer.** Relier les cinq cartes à la bonne étape selon le compte, les adhésions et le lancement. Avant lancement, le bouton « Ouvrir mon profil » d’un Viewer déjà inscrit demande les boosters. Préserver le règlement, les confirmations et la navigation dans le même onglet.
- **Lot 03 à rédiger.** Distinguer les trois sources de boosters et le Connexion Pass. PayPal ne double pas les drops. Le quota de trois indiqué dans la FAQ est obsolète. Le [modèle de référence](https://github.com/DeadelusTV/TCG/blob/62bbbb29418fdfdcc3169d321711e315dbf0fb96/supabase/migrations/20261218225826_manual_drop_first_immediate.sql) reste configurable par DCG.
- **Lot 04 à préparer.** Clarifier les états sans DCG, les erreurs de lecture, les échanges sans carte et les liens vers captures ou vidéos dans Contact. Coordonner avec TCG la compatibilité des adresses Catalogue et Constellation et le formulaire du jeu.

Avant le soutien payant, faire valider les CGV et clarifier la visibilité du pseudo dans les remerciements, annoncée avec accord dans la fenêtre et par défaut dans la notice de confidentialité. Restent à vérifier en conditions réelles les nouvelles adhésions, les compteurs et les gains multi-DCG, les transitions du badge Live et les paiements.

## Ouverture du DCG en cas de coupure — 28 décembre 2026

Si la vérification du compte échoue temporairement, le portail bloque l’ouverture et propose de réessayer depuis la même communauté. La [vérification du compte](dcg-portal-structure.md#ouverture-du-dcg-en-cas-de-coupure--28-décembre-2026) reste obligatoire avant tout transfert vers le jeu.

## Compte du portail et déconnexion — 27 décembre 2026

Le [contrôle de session](dcg-portal-structure.md#vérification-du-compte-et-déconnexion--27-décembre-2026) distingue une panne temporaire d’une session refusée. La déconnexion habituelle ferme la session courante. Une confirmation protège la fermeture sur tous les appareils. Essais locaux avec des comptes fictifs. L’origine des trois refus de renouvellement du 27 reste inconnue.

## Badge Live du portail TEST — 26 décembre 2026

Le [retrait de l’ancien relais](dcg-portal-structure.md#retrait-du-relais-du-badge-live--26-décembre-2026) est testé en local. Les 273 tests du portail réussissent, dont la vérification des badges sur deux DCG quand une des lectures échoue. La lecture par DCG et le lecteur Twitch du site restent indépendants. Publication et vérification sur TEST à venir.

## Réouverture depuis un favori du jeu — 23 décembre 2026

Le [relais du portail TEST](dcg-portal-structure.md#adresse-générique-du-jeu--23-décembre-2026) retrouve le compte après fermeture du jeu. Il ouvre le seul DCG actif ou propose un choix entre les communautés autorisées. Les essais locaux avec comptes fictifs couvrent Chrome et Brave. Vérifier la réouverture et le renouvellement naturel avec un compte réel après publication.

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


