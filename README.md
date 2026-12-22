# DeadelusTV — site principal

## Tester Phasmophobia V2 sur le portail

Cette branche reprend le portail de `developpement/tcg-attente` au [commit c3be917](https://github.com/DeadelusTV/deadelusTV/commit/c3be917732fc36cb35ea820fdaac6d0111a805c9). Les actualités restent dans le canal `preview`. Le carnet propose une publication privée réservée aux administrateurs. Les essais utilisent les services du portail et ne constituent pas une base de données jetable.

Avant une séance de test, actualiser les références Git avec `git fetch origin`, puis lancer `npm run test:phasmo-v2` et `npm test` une fois les dépendances installées. En cas d’écart, examiner les fichiers signalés avant d’actualiser la référence dans `scripts/check_phasmo_v2.cjs`. Le contrôle compare les sources de l’interface et des fonctions aux fichiers de TCG attente. Il ne modifie aucun fichier. Les tests de rédaction et du carnet utilisent des données fictives.

La [roadmap](docs/ROADMAP.md) précise les différences volontaires et les limites des vérifications. Le reste de ce document retrace les versions précédentes.

Site public : https://www.deadelustv.com/
Dépôt : https://github.com/DeadelusTV/deadelusTV
Roadmap : [docs/ROADMAP.md](docs/ROADMAP.md)

## Livraison du 31 octobre 2026

Journal V7 et lecteur officiel, carte TikTok animée, menu Twitch commun avec gestion Crew, textes légaux finalisés dans l'interface et nouvelle illustration Crew : voir [le détail de la livraison](docs/livraison-phasmo-main-20261031.md). Le carnet commence avec un brouillon vierge ; son contenu reste privé jusqu'à sa publication officielle. Les News, consentements, Twitch et mises à jour Pavillon Noir de main sont conservés.

## Branche de test — portail DCG, 5 novembre 2026

La branche `developpement/tcg-attente`, réalignée avec `main`, prépare le portail commun à la place de la page d’attente : annuaire, règles, Mon compte et emplacements du Pass et des collections communes. Le DCG DeadelusTV reste relié au jeu Workers existant. [Parcours, fichiers et vérifications](docs/dcg-portal-structure.md). Ce lot n’est pas fusionné sur `main` et ne modifie pas le site officiel OVH.

## Contact et suivi — branche de test

La branche `developpement/tcg-attente` ajoute le lien Contact dans le pied de page, les conversations « Mes demandes » et le panneau d’administration du site. Connexion Twitch obligatoire ; suggestions, contestations et demandes de déblocage de DCG sont prises en charge. [Fonctionnement, permissions et vérification](docs/contact-support.md). Ce lot ne publie pas le site officiel OVH.

## Architecture et publication

Le portail est un site statique (HTML, CSS, JavaScript), servi depuis `public/` sur OVH. Aucun service Supabase supplémentaire n'est nécessaire pour les pages de présentation Phasmophobia et TCG. Les modules Crewmong Us et Pavillon Noir suivent leurs intégrations propres ; ne pas considérer leurs données ou leur administration comme celles du TCG.

`main` est la branche qui déclenche `.github/workflows/deploy-ovh.yml` : construction des fichiers statiques dans une nouvelle release OVH, transfert SSH vérifié puis activation de `/var/www/deadelustv/accueil/current`. Le workflow ne publie que `public/`, et les clés d'accès OVH sont des secrets/variables GitHub Actions. Ne jamais ajouter de secret dans `public/`.

Les branches de développement sont indépendantes. La démo `preview/presentation-deadelus`, publiée séparément sur Cloudflare Pages, n'est pas une source de vérité pour le reste de l'accueil : **ne jamais fusionner l'intégralité de cette branche sur `main`** sans revue des fichiers.

## Pages actuellement publiées

- **Accueil** : lecteur Twitch avec écran hors ligne personnalisé et texte néon ; dernière vidéo principale YouTube, rubrique TikTok, liens sociaux et accès aux univers. Conserver le fonctionnement et les ajustements du site officiel en faisant évoluer d'autres pages.
- **Phasmophobia V2** (`#phasmophobia`) : bandeau visuel, galerie des tutoriels Shorts issus de la playlist officielle et présentation visuelle du carnet des enquêteurs. Galerie : `public/modules/phasmophobia/module.js`, styles : `public/modules/phasmophobia/style.css`, données : `public/data/phasmo-shorts.json`. L'éditeur et le lecteur du livre interactif sont intégrés depuis la livraison du 31/10 ; le contenu démarre vierge et reste à publier.
- **TCG** (`#tcg`) : page d'attente immersive « Un nouvel univers se prépare » avec cartes symboliques, sans révélation des mécaniques du futur jeu. Style isolé dans `public/assets/tcg-attente.css`. L'ancien booster fictif n'est plus proposé sur cette page.
- **Crewmong Us / Pavillon Noir** : intégrations existantes, conservées lors de la publication ciblée des deux rubriques ci-dessus. Se référer aussi à `docs/crewmongus-integration.md` et `docs/pavillon-noir-integration.md` pour leur historique d'intégration.

Les pages Phasmo V2 et TCG d'attente ont été publiées sur `main` le **25 octobre 2026** (commit `8db665fbf9d4b966e815a7d580fbbb4991ca3e1a`). La correction de libellé « Pavillon Noir » déjà présente sur `main` a été conservée. Ne pas confondre cette publication avec le **prototype de livre interactif Phasmo** en cours sur `developpement/phasmo-v2`, non retenu pour cette publication.

## Actualités Phasmophobia : News et éditeur privé (terminés et validés)

**28 octobre 2026 :** Yekelle confirme l’éditeur officiellement terminé après validation de Mattarix, avec mise en page publique validée. Suite : maintenance sur remontée de bugs et évolutions sur suggestion d’amélioration.

Le module **News Phasmophobia** et son éditeur réservé sont intégrés au site officiel ; ne pas les confondre avec le livre interactif, encore en travail. La section News affiche les articles publiés (et une carte fixe vers Kinetic Games avec son logo), tandis que le bureau de rédaction est accessible à l'adresse `/modules/phasmophobia/editor-private.html` après connexion Twitch via Supabase et contrôle des permissions RLS (`phasmo_news_editors` / `phasmo_news_admins`). Aucune permission n'est déduite du rôle TCG ou du pseudo Twitch.

L'éditeur propose brouillons privés avec persistance F5, sauvegarde automatique/manuelle, aperçu WYSIWYG, import/export JSON, uploads ou URLs d'images PNG/JPEG/GIF/WebP (animés, 10 Mio max), intégration YouTube/Shorts, publication/mise à jour et retrait. Le bouton **Supprimer ce brouillon** est bien dans les actions supérieures. Les médias publiés sont copiés dans un bucket public ; les médias du brouillon restent privés.

**Séparation impérative des données** : sur `developpement/phasmo-v2`, les brouillons sont dans `phasmo_news_drafts` et les articles dans `phasmo_news_articles.stage='preview'` ; sur `main`, les brouillons sont dans `phasmo_news_drafts_production` et les articles dans le canal `stage='production'`. Ne jamais migrer les brouillons de test automatiquement. Le lecteur n'affiche que les articles `status='published'` de son canal. Les intégrations YouTube du lecteur respectent le consentement global existant.

Voir la [documentation technique du module](docs/phasmo-news-editor.md) et la [documentation complète sur Drive](https://docs.google.com/document/d/1vqHaregg5l-UjjADw3qtzpt79vX0nfxGjt9LFng2kvI/edit).

## Deux actualisations YouTube distinctes

### 1. Dernière vidéo principale de l'accueil

- `scripts/update-youtube.py` consulte la page publique des vidéos YouTube (pas la playlist Phasmo), sans clé API.
- `public/data/latest-youtube.json` fournit la vignette et le titre.
- La tâche OVH vérifie la chaîne à la minute 17 de chaque heure après son activation. Elle ne modifie que `data/latest-youtube.json` si la vidéo ou ses métadonnées ont changé. Le navigateur relit ce fichier lorsque l’accueil est visible. TikTok renvoie toujours au profil de DeadelusTV en attendant la configuration de son accès.
- GitHub Actions contrôle le dernier succès du VPS à la minute 47, dans la limite des délais de GitHub. Si le contrôle arrive après plus de 90 minutes sans succès, la tâche tente une collecte de secours et signale une erreur dans Actions. Le serveur inscrit également les échecs dans son journal. La date de modification du JSON ne permet pas de déduire la date du dernier contrôle.

#### Exploitation de la tâche horaire

Dans GitHub Actions, ouvrir [Vidéos de l’accueil](https://github.com/DeadelusTV/deadelusTV/actions/workflows/refresh-youtube.yml) sur `main`. Attendre le succès du déploiement OVH du même commit avant une installation. Les scripts sont copiés sous `/var/www/deadelustv/accueil/.home-videos/`, hors des versions publiques. Le compte `deploy-web` utilise sa propre crontab, sans privilège administrateur ni jeton GitHub sur le VPS.

| Opération | Effet |
| --- | --- |
| `audit` | Vérifie les outils, le service cron, le planning et la version active, sans modifier la crontab. |
| `install` | Installe les scripts du commit déployé. Lance un essai par le vrai planificateur et bascule à la minute 17 uniquement après une collecte réussie. En cas d’échec de cet essai, rétablit le planning précédent si personne ne l’a modifié. |
| `status` | Contrôle le service, la présence de la tâche et l’âge du dernier succès. |
| `github` | Force une collecte depuis GitHub, sans changer l’horodatage du contrôle VPS. |
| `disable` | Retire uniquement la tâche gérée pour l’accueil. Les vérifications GitHub à la minute 47 reprennent la collecte en attendant une réinstallation. |

Une nouvelle version du collecteur sur `main` doit être réinstallée avec `install` après son déploiement. En cas d’interruption durant l’essai, utiliser `audit`, puis `install` ou `disable`. L’essai expire au bout de trois minutes. Les sauvegardes, l’activation d’une version et l’écriture du fichier utilisent le même verrou. La playlist des Shorts Phasmophobia garde son calendrier distinct.

### 2. Galerie de tutoriels Phasmophobia

- Source : https://www.youtube.com/playlist?list=PL-fyrrZ6KfGkn4a2bt07-HqyjIncP_X7g.
- `scripts/update-phasmo-shorts.py` utilise YouTube Data API v3 pour récupérer les métadonnées publiques de la playlist, avec pagination. Il vérifie les identifiants, déduplique, conserve l'ordre de la playlist et écrit atomiquement le JSON. Il ne télécharge **aucune vidéo**.
- Le secret GitHub Actions `YOUTUBE_API_KEY` est lu **uniquement par GitHub Actions**. La clé doit être limitée à l'API YouTube Data API v3 et jamais ajoutée au dépôt ni exposée dans le navigateur. Le test sur la branche de développement a réussi le 25/10/2026. Le premier workflow sur `main` a également réussi le 25/10/2026 : récupération YouTube, vérifications locales et transfert SSH OVH, exécution GitHub Actions `40218578291`. La fiabilité des prochains déclenchements programmés reste à surveiller via Actions.
- `.github/workflows/refresh-phasmo-shorts.yml` vérifie **quatre fois par jour**, à **01:13, 07:13, 13:13 et 19:13 UTC**, avec lancement manuel possible sur `main`. La publication modifie uniquement `data/phasmo-shorts.json` sur le VPS, sans commit automatique.
- La galerie affiche jusqu'à **10 cartes** et propose le lien vers la playlist. Son affichage dépend de la disponibilité des miniatures YouTube.

En cas d'échec ou de réponse vide de YouTube, ne pas écraser le dernier JSON valide. Le déploiement général OVH tente lui aussi l'actualisation et conserve les données du site précédent si la collecte échoue ou si la clé manque. Les deux workflows YouTube et le workflow de déploiement partagent un même groupe de concurrence pour éviter des écritures simultanées sur `current`.

**Limites :** les horaires GitHub Actions sont indicatifs, pas des garanties de déclenchement à la minute ; sur les dépôts publics inactifs, les workflows planifiés peuvent être désactivés. La clé et les quotas de YouTube Data API v3 restent à surveiller. Les données et leur actualisation sont indépendantes de Supabase.

## Contrôles et tests

- Tests de récupération sans réseau : `python3 -m unittest discover -s scripts -p 'test_phasmo_shorts.py'`.
- Lancer manuellement **Actualiser les Shorts Phasmophobia** dans GitHub → Actions après la mise en place sur `main`. Vérifier que l'étape de transfert OVH réussit ; un simple test sur une branche de développement ne prouve pas la publication.
- Vérifier dans le navigateur : `/#accueil`, `/#phasmophobia`, `/#tcg`, mobile, lecture Twitch et contenu de la galerie Phasmo.
- Après tout changement de `main`, vérifier le workflow **Deployer l'accueil sur OVH**, puis le rendu du site officiel.

## Ce qui n'est PAS publié

Le livre interactif Phasmo, sa direction artistique avancée, son feuilletage et ses éventuelles fiches issues du bot Discord restent **en développement / à valider** sur `developpement/phasmo-v2`. Ils ne doivent pas être assimilés au carnet décoratif actuellement publié ni intégrés automatiquement sur `main`.

Voir [la roadmap](docs/ROADMAP.md) pour le statut, les limites et les prochaines décisions.




## Administration du site sur la branche DCG

Le panneau issu de V2 est repris sur `developpement/tcg-attente` à l’adresse `/admin/access-center.html` : Gestion des accès, Configuration des droits et Demandes. Il utilise la connexion Twitch commune et les accès Site existants. Les droits Phasmo/Crew affichés en préparation n’accordent aucun accès effectif à ces modules. Voir [Contact et administration](docs/contact-support.md).

Vérifications : `node --test scripts/test_contact_centre.cjs` ; après installation de jsdom 27.0.1 pour les tests, `node --test scripts/test_access_center.cjs`. Les tests de base de données et les deux migrations se trouvent dans `Yekelle/TCG`. Aucun changement de `main` du site ni déploiement OVH n’est inclus.
