# Phasmophobia — News et éditeur privé

## Recette Phasmo V2 — 20 décembre 2026

Le portail et l’éditeur reprennent le code de TCG attente. L’éditeur V2 enregistre ses brouillons dans `phasmo_news_drafts`. Le lecteur, les médias publiés et les opérations sur les articles utilisent le canal `preview`. Un article publié sur la démo peut être lu par ses visiteurs. Un brouillon reste privé. Les fonctions de rôle et de contrôle des révisions restent celles du portail.

Le contrôle `scripts/test_phasmo_v2.cjs` simule la lecture, la création, la modification, le retrait et la suppression, ainsi que l’accès à la publication privée du carnet. Il n’écrit sur aucun serveur. Les contrôles doivent être rejoués après une évolution du portail ou du canal de test.

## Historique de l’éditeur

**État : 28 octobre 2026 — terminé et validé.** Yekelle confirme la clôture officielle de l’éditeur News après validation de Mattarix ; mise en page publique également validée. Les prochaines interventions relèvent de la maintenance sur remontée de bugs ou de suggestions d’amélioration. Le livre interactif des preuves est un **chantier distinct, non validé**.

Documentation complète sur Drive : [Phasmophobia — Actualités et éditeur privé : documentation et suivi](https://docs.google.com/document/d/1vqHaregg5l-UjjADw3qtzpt79vX0nfxGjt9LFng2kvI/edit).

## Accès et parcours

- Public : https://www.deadelustv.com/#phasmophobia ; sous-onglets **News / Livre / Tutos**.
- Éditeur production : https://www.deadelustv.com/modules/phasmophobia/editor-private.html
- La connexion passe par **Supabase Auth / OAuth Twitch**. La page HTML peut être ouverte publiquement, mais les requêtes de lecture/écriture ne doivent passer qu'avec les **droits RLS** appropriés.
- Droits indépendants de l'administration TCG/Twitch : `public.phasmo_news_editors` ou `public.phasmo_news_admins` avec `enabled=true`. Ne jamais supposer un droit depuis un pseudonyme ou un rôle de modération Twitch.
- URLs de redirection OAuth à autoriser pour les domaines concernés. Ne pas committer de secret.

## Fonctionnalités livrées

- Brouillons privés persistants sur Supabase après F5, autosauvegarde et bouton **Enregistrer**.
- **Nouveau brouillon**, liste de brouillons, **Rédaction/Aperçu**, import/export de sauvegardes **JSON**.
- Barre d'actions : Enregistrer, Exporter, Importer, Publier/Mettre à jour et **Supprimer ce brouillon**. Ce dernier a été déplacé en haut et validé.
- Éditeur WYSIWYG : texte mis en forme, titres, alignements, listes, citations, liens, images intégrées dans le corps et vidéos YouTube/Shorts.
- Métadonnées contrôlées : titre (≤160), résumé (≤350), date, crédit de traduction, URL HTTPS **kineticgames.co.uk/news[/...]**, slug (≤100, minuscules/chiffres/tirets). Le slug publié est immuable.
- **Publication, mise à jour, retrait** des articles via `phasmo_news_articles` ; retrait = `status='unpublished'`, distinct de la suppression d'un brouillon.
- **Vignettes News** (articles publiés), carte permanente de la source officielle avec `public/assets/kinetic-games-news.webp`.
- YouTube sur le lecteur public : intégration et miniatures régies par le consentement existant ; ne pas contourner `DEADELUSTV_CONSENT` / `DEADELUSTV_EMBEDS`.

## Cloisonnement impératif test / production

| | Développement (`developpement/phasmo-v2`) | Production (`main`) |
|---|---|---|
| Brouillons | `public.phasmo_news_drafts` | `public.phasmo_news_drafts_production` |
| Articles | `phasmo_news_articles.stage='preview'` | `phasmo_news_articles.stage='production'` |
| Médias publiés | `preview/<uuid>/...` | `production/<uuid>/...` |
| Lecteur public | stage preview + published | stage production + published |

Le bucket `phasmo-news-draft-images` est **privé** ; `phasmo-news-published-images` est public pour les images publiées. La publication copie les originaux requis du premier vers le second. **Ne jamais transférer automatiquement les brouillons de dev vers la production** à l'occasion d'une fusion de code.

## Formats, limites, sauvegardes

- Couverture ou images dans l'article : upload PC ou URL HTTPS ; PNG, JPEG, GIF (animé), WebP (animé), **10 Mio maximum par fichier**. Au plus 40 images par article publié et 40 brouillons chargés dans le bureau.
- Préférer l'import du GIF/WebP d'origine : le copier-coller presse-papiers peut convertir l'animation en image fixe.
- La sauvegarde JSON ne comprend pas nécessairement les binaires du bucket privé : ne pas interpréter un export JSON comme migration automatique de médias.
- YouTube : liens vidéo, Shorts, live et `youtu.be` acceptés si l'identifiant est valide ; le lecteur public impose son contrôle de consentement.
- Les articles publics Supabase priment sur les éventuelles archives statiques `public/data/phasmo-news.json` lors de la déduplication.

## Fichiers principaux

- `public/modules/phasmophobia/editor-private.html` : interface.
- `public/modules/phasmophobia/editor-private.js` : Auth Twitch, ACL, backend des brouillons privés et stockage.
- `public/modules/phasmophobia/editor-native.js` : rédaction WYSIWYG, prévisualisation, enregistrement, JSON.
- `public/modules/phasmophobia/news-publication.js` : validation, publication et retrait, par `STAGE`.
- `public/modules/phasmophobia/news-access.js` : entrée de gestion du site public et droits d'accès.
- `public/modules/phasmophobia/news.js` : lecteur, cartes, publications `status='published'`.
- `public/modules/phasmophobia/news.css`, `editor-*.css` : styles isolés.

## Contrôles de régression

1. Accès Twitch autorisé et refus pour un compte sans rôle News.
2. Saisie + autosauvegarde + F5 ; import/export JSON ; suppression uniquement du brouillon.
3. Images privées et publiées, animation GIF/WebP originale, limites de taille ; lien HTTPS et URL Kinetic.
4. YouTube et Shorts, lecteurs et miniatures avec/sans consentement.
5. Publier, modifier et retirer ; conserver les slugs ; vérifier la carte permanente Kinetic.
6. Isoler la production du preview : vérifier qu'aucun brouillon ou article de test ne se retrouve sur `main`.
7. Vérifier le responsive, la navigation, et absence de modification des autres modules.

## Maintenance — défilement et styles, 9 décembre 2026

Signalement du 8 décembre 2026, vidéo de 13 h 41 : remontées lors du changement de type de texte et réactivation du gras/soulignement pendant leur désactivation successive.

- Le focus revient dans l'éditeur avec `preventScroll` avant la restauration de la sélection. Les positions de défilement de la page et des conteneurs sont conservées pendant la restauration et la mise en forme, y compris les changements de hauteur des titres.
- Une sélection toujours en place n'est plus réinstallée à chaque clic : cela conserve les styles choisis pour la prochaine saisie. Les deux extrémités, le sens de sélection et les boutons sont synchronisés avec la sélection native. Le souvenir de sélection est réinitialisé à l'ouverture d'un autre brouillon.
- Les annulations et rétablissements gardent leur historique et leur défilement natifs. Les URL du chargeur et du moteur portent la version `20261209.1`.

### BUG 01 — recette du défilement

Tests navigateur sur un article de 100 paragraphes : changements répétés entre texte normal, titre de section et sous-titre ; curseur et sélection inversée ; restauration après perte de sélection ; conservation de la position de défilement et de la ligne visible. Un scénario au clavier couvre aussi une largeur de 390 px.

### BUG 02 — recette des mises en forme

Les six ordres de désactivation par paires entre gras, soulignement et italique sont couverts. Les tests vérifient les états réels et visuels, la reprise en texte normal, la conservation du texte déjà stylé, la sauvegarde et la réouverture locales. Un autre scénario couvre la mise en forme d'un texte sélectionné et les trois styles ensemble ; le clavier et l'annulation/rétablissement sont également contrôlés.

### Exécuter les tests

```sh
cd tests/phasmo-editor-browser
npm ci
npx playwright install chromium
npm test
```

Le workflow `check-phasmo-editor.yml` lance ces scénarios sur les PR concernées. Le serveur de test sert l'interface et le moteur du dépôt avec des brouillons locaux dans un profil de navigateur isolé, sans authentification ni requête de production. Il ne valide donc pas une sauvegarde distante authentifiée ; celle-ci reste à contrôler dans la recette utilisateur. Pour utiliser un Chrome déjà installé : `PHASMO_BROWSER_CHANNEL=chrome npm test` (syntaxe shell POSIX). Les dépendances sont isolées dans `tests/phasmo-editor-browser` pour préserver les fichiers npm du chantier TCG. `PHASMO_EDITOR_PUBLIC_ROOT` permet de rejouer la même recette sur une copie vérifiée des ressources servies, toujours sur le serveur local isolé.

### Compatibilité avec les chantiers en cours

Vérification du 9 décembre 2026 sur `main` à `2124de5` : la PR #81 est fusionnable ; les PR ouvertes #42 et #37 modifient le carnet, #33 les horaires des workflows, sans fichier commun avec ce correctif. Le chantier Contact n'a pas non plus de recouvrement. Les dépendances de test ont été isolées pour supprimer les conflits npm initialement introduits avec `developpement/tcg-attente`.

Les branches longues TCG et Phasmo V2 divergent déjà de `main` sur l'accueil et certains fichiers partagés. Une simulation `git merge-tree` confirme ces conflits antérieurs : cette livraison ne fusionne aucune de ces branches. La future reprise de Phasmo V2 devra également réconcilier la version du chargeur `editor-private.js` en conservant le moteur corrigé et la séparation preview/production. L'absence de conflit pour la PR #81 vers `main` ne constitue donc pas une validation d'une fusion globale de ces anciennes branches.

### Non-régression automatisée complémentaire

La recette navigateur comporte 19 scénarios : les 12 contrôles du correctif, plus listes à puces et numérotées avec sous-listes/retraits, liens et alignements, métadonnées et slug, collage en texte brut, changement et suppression isolée des brouillons, couverture et image par URL, carte YouTube avec chargement au clic, export/import JSON et rejet d'un JSON invalide. Un scénario valide aussi l'import des 100 repères du brouillon de recette réelle. Les sauvegardes locales, réouvertures, aperçus et erreurs JavaScript non interceptées sont contrôlés. Les médias externes sont simulés dans le navigateur de test ; l'envoi réel des fichiers privés relève de la recette ci-dessous.

### Recette réelle avec un compte habilité — validation utilisateur requise

**Statut : en attente d'exécution et de validation par l'utilisateur.** Une fusion ou un workflow vert ne clôt pas ce chantier. Version attendue : **20261209.1**.

Préparation : ouvrir [le bureau officiel](https://www.deadelustv.com/modules/phasmophobia/editor-private.html), se connecter avec le compte Twitch habilité et actualiser avec Ctrl+F5. Utiliser uniquement un nouveau brouillon privé nommé « RECETTE PRIVÉE — Éditeur Phasmo — 2026-12-09 ». Un [brouillon JSON de 100 paragraphes](../tests/phasmo-editor-browser/fixtures/recette-reelle.json) est prêt à importer via **Importer un JSON** ; il crée une copie distincte et ne publie rien. Garder ce brouillon pour le retour de recette.

Pour un relevé facultatif de version, après ouverture de l'éditeur, la console du navigateur peut lire `document.querySelector('#wys-editor')?.dataset.editorRelease` : résultat attendu `20261209.1`. Le marqueur public [deployment-version.json](https://www.deadelustv.com/data/deployment-version.json) permet de relever le commit et l'opération GitHub déployés.

| ID | Manipulation réelle | Résultat attendu | Résultat utilisateur |
|---|---|---|---|
| R01 | Se connecter, charger les brouillons, importer le JSON de recette. | Les brouillons existants restent présents ; une nouvelle copie privée est créée et s'enregistre sans erreur. | À exécuter |
| R02 | Descendre au repère 40, placer le curseur, changer successivement Texte normal → Titre de section → Sous-titre → Texte normal, puis recommencer au repère 80. | Aucun saut de page ; la ligne reste visible et le curseur reste sur la même ligne. | À exécuter |
| R03 | Sélectionner une partie d'une ligne, puis plusieurs lignes, dans les deux sens ; appliquer les trois types de texte. | Le texte sélectionné et ses limites sont conservés ; la mise en forme s'applique au bon endroit. | À exécuter |
| R04 | Activer gras et soulignement, taper « DOUBLE A », désactiver gras puis soulignement, taper « NORMAL A ». | Les boutons s'éteignent indépendamment ; NORMAL A est normal ; DOUBLE A garde les deux styles. | À exécuter |
| R05 | Refaire R04 en désactivant soulignement puis gras ; refaire avec italique et avec les trois styles. | Aucun style précédemment désactivé ne se réactive ; les boutons correspondent au texte réellement saisi. | À exécuter |
| R06 | Ajouter « SAUVEGARDE MANUELLE » avec l'heure, modifier résumé/crédit, cliquer **Enregistrer** et attendre **Brouillon et images enregistrés sur Supabase** ; faire F5 et rouvrir ce brouillon. | Le marqueur, les métadonnées et tous les styles sont relus du serveur à l'identique. Le message seul ne suffit pas à valider ce test. | À exécuter |
| R07 | Ajouter « AUTOSAUVEGARDE » avec l'heure sans cliquer Enregistrer ; attendre la confirmation, fermer l'onglet puis rouvrir le bureau officiel. | Le brouillon contient la dernière modification et les changements de styles, sans dépendre de l'onglet précédent. | À exécuter |
| R08 | Ajouter une image du PC dans le corps et une couverture, puis un GIF/WebP animé si disponible ; attendre la confirmation, faire F5. | Les images privées et la couverture reviennent ; l'animation d'origine est conservée. Aucun message d'envoi ou de sauvegarde refusé. | À exécuter |
| R09 | Créer puces, numéros et une sous-liste, puis remonter d'un niveau ; centrer/aligner un paragraphe, ajouter un lien ; utiliser Annuler/Rétablir et coller du texte. | Listes, liens, alignements et texte restent corrects en rédaction, aperçu et après F5. | À exécuter |
| R10 | Ajouter une vidéo YouTube/Shorts par URL et une image HTTPS ; passer en aperçu puis revenir en rédaction. | Les médias et le texte voisin restent présents ; la vidéo attend un clic pour charger son lecteur. | À exécuter |
| R11 | Exporter le brouillon puis réimporter le JSON. | Une seconde copie est créée ; le brouillon initial reste intact. Les images privées restent des références et ne sont pas incluses dans le JSON. | À exécuter |
| R12 | Ouvrir un autre brouillon puis revenir à celui de recette, vérifier les publications existantes en lecture. | Aucun texte ni aucune sélection de l'autre brouillon n'affecte celui de recette ; les publications existantes ne sont pas modifiées. | À exécuter |

La recette ne demande pas de publier ni de retirer un article réel. Les tests de logique de publication/retrait sont exécutés séparément ; leurs écritures publiques ne font pas partie de cette recette de brouillon privé.

Retour à fournir : navigateur/version, date et heure Europe/Paris, identifiant ou titre du brouillon de recette, résultats R01–R12, éventuel message exact et numéro de repère concerné. Ne transmettre ni jeton de session ni mot de passe. Décision de clôture : **à renseigner par l'utilisateur après les essais réels**.

## À ne pas confondre

- **Livre de preuves interactif** : encore en cours sur la branche Phasmo V2, non déployé comme produit final.
- **Webhook Discord des News** : piste future, pas implémentée.
- **Visuel TikTok animé / halo** : chantier séparé de l'éditeur News.

## Retours d’utilisation — 27 octobre 2026

- Yekelle confirme la connexion de Mattarix à l’éditeur ; les corrections suivantes concernent ses premiers retours d’utilisation.
- Listes à puces et numérotées : le navigateur pouvait insérer `ul`/`ol` dans un paragraphe. La conversion vers le document JSON ne lisait que les listes à la racine et supprimait ainsi leur structure dans l’aperçu et les sauvegardes. La lecture parcourt désormais les blocs imbriqués ; la reconstruction conserve aussi les sous-listes et tous les paragraphes d’un élément.
- Régression ciblée : puces et numéros à la racine, dans un paragraphe ou un conteneur ; aperçu et aller-retour JSON/reconstruction ; sous-listes, texte autour, mises en forme et médias. Aucun changement des tables, permissions ou canaux de publication.
- Une liste déjà enregistrée sans sa structure doit être remise en forme avec le bouton correspondant : le correctif ne peut pas déduire les anciennes listes à partir du seul texte.

## Sous-listes — 28 octobre 2026

- Commandes « Sous-liste » et « Remonter » dans la barre de mise en forme ; raccourcis Tab et Maj+Tab uniquement quand le curseur est dans une liste. Ailleurs, Tab conserve sa navigation habituelle.
- Les listes à puces ou numérotées peuvent être imbriquées jusqu’à cinq niveaux au total. Un élément parent doit exister au-dessus ; les retraits ne doivent pas dépasser la profondeur conservée par le document JSON.
- Lecture des sous-listes que Chrome peut placer directement dans une autre liste, après l’élément parent. La sauvegarde les rattache au bon élément sans aplatir leur contenu.
- Contrôles ciblés : structure Chrome, sous-listes mixtes, cinq niveaux, aperçu et reconstruction depuis JSON. Conserver la séparation preview/production et les permissions existantes.

### Retour utilisateur et présentation des puces — 28 octobre 2026

- Yekelle confirme les sous-listes à puces. Elle signale que les sous-listes numérotées ne fonctionnent pas dans son essai ; point non bloquant, à examiner séparément. Les tests sur le prototype ne valent donc pas validation de la numérotation dans le bureau privé.
- Formes de puces selon la profondeur : disque plein, cercle vide, carré, puis disque plein et cercle vide pour les niveaux quatre et cinq. Styles communs à la rédaction, à l’aperçu et à l’article public ; aucun changement du contenu sauvegardé.

## Articles longs et anciens brouillons — 28 octobre 2026

- La barre de mise en forme reste en haut de l’écran pendant le défilement dans l’article : le conteneur utilise overflow:clip plutôt que hidden, qui empêchait le sticky de suivre le défilement de la page. Le focus des commandes conserve la position de défilement.
- Compatibilité après rechargement : le premier paragraphe d’un élément de liste est rendu directement dans le li, tout en conservant les sous-listes et les autres paragraphes. Dans Chrome, le p enveloppant conduisait la commande indent à créer un blockquote visuel au lieu d’une sous-liste, dont le retrait disparaissait à la sauvegarde. Le contenu JSON et les mises en forme restent conservés ; aucune écriture directe en base.
- Ressources de l’éditeur versionnées pour charger le même moteur et les mêmes styles après une mise à jour. Le cas exact du brouillon de Mattarix reste à confirmer avec son retour ; aucune lecture de ses métadonnées d’authentification n’a été effectuée.

## Lecture publique : largeur et listes — 28 octobre 2026

- Le corps de l’article public utilise la même largeur intérieure que la couverture ; la limite de 800 px est conservée sur les figures du corps, centrées, pour ne pas agrandir les images.
- Listes et sous-listes publiques : interligne à 1,6, marges entre éléments à 4 px, suppression de la marge de paragraphe de 23 px à l’intérieur des puces et espacement réduit des sous-listes. Les paragraphes successifs d’un même élément conservent une petite séparation.
- Modifications limitées au lecteur public ; styles et contenu de l’éditeur inchangés. Feuille news.css versionnée dans l’accueil pour charger le nouvel habillage.

## Validation de Mattarix et navigation publique — 28 octobre 2026

- Retour utilisateur : Mattarix valide l'éditeur pour le moment ainsi que la mise en page publique. Les éventuels nouveaux bugs ou besoins seront signalés au fil de l'usage.
- Les images du corps peuvent désormais occuper la même largeur que le texte et la bannière, selon la modification CSS appliquée par Yekelle sur main. Les listes restent resserrées.
- Un bouton « Retour aux news » figure après le contenu et les crédits de chaque article. Il ramène aux cartes des News et replace la vue sur le panneau News.
- Fermer le panneau déroulant News quitte l'article ou les archives en cours et rétablit la liste. Sa réouverture montre donc les cartes ; l'URL de lecture est retirée sans ajouter une entrée dans l'historique et sans remonter la page.
- Ces changements concernent la consultation publique ; les contenus, droits et brouillons ne sont pas modifiés.
- Vérifications : retour du bas vers les cartes, fermeture/réouverture après lecture, liens directs et archives sur la version de test ; retour du bas et fermeture/réouverture également contrôlés sur le site officiel dans Chrome.

## Clôture officielle — 28 octobre 2026

28 octobre 2026 — clôture officielle : Yekelle déclare l’éditeur News officiellement terminé après validation de Mattarix. La mise en page publique est également validée. Le chantier passe en maintenance : corrections sur remontée de bugs et évolutions sur suggestion d’amélioration. Cette clôture concerne les News et leur éditeur ; elle ne clôt pas le chantier distinct du Livre de preuves. Le signalement antérieur sur les sous-listes numérotées reste une limite connue non bloquante, sans nouvelle confirmation de résolution.

## Abonnement News sur Discord — 1er novembre 2026

- Bouton public « Recevoir les news sur mon Discord » dans la rubrique News, sous la forme d’un lien standard avec l’icône Discord. Le visuel licorne et le bouton désactivé de prévisualisation sont retirés.
- Destination : https://www.deadelustv.com/phasmophobia/discord-news ; la page d’abonnement est servie séparément sur le site officiel.
- Le bouton est placé hors du conteneur privé de rédaction : visible sans connexion Twitch et sans rôle News. L’abonnement se poursuit sur Discord avec les autorisations nécessaires sur le serveur choisi.
- Reprise ciblée sur main et alignement du bouton sur developpement/phasmo-v2 ; aucune modification des permissions de rédaction, des articles ou des brouillons.

## Raccordement du relais Discord au Supabase du VPS

Le relais `deadelustv-news.service` lit les articles publiés avec l’adresse Supabase et la clé publique configurées dans `/etc/deadelustv-news/config.json`. Le 9 décembre 2026, cette configuration pointait encore vers Supabase Cloud. L’article Edgefield du 8 décembre figurait dans le flux du VPS.

Lancer d’abord le contrôle en lecture seule sur le VPS, avec le script copié depuis le dépôt.

```bash
sudo python3 -B scripts/reconfigurer-relais-news.py
```

Le script récupère la clé publique utilisée par la page News officielle, vérifie le flux du VPS et indique les articles présents uniquement dans ce flux. Il contrôle aussi le validateur du relais installé sous `/opt/deadelustv-news`. Ce validateur doit accepter le JWT du rôle `anon` utilisé par le VPS, en plus du format `sb_publishable_`.

Pour appliquer le raccordement, arrêter la minuterie et laisser le cycle d’envoi en cours se terminer. Si le service est dans l’état `failed`, réinitialiser cet état après l’arrêt de la minuterie. Le script vérifie l’état des deux unités et sauvegarde chaque fichier qu’il modifie. Il adapte le contrôle de format du relais et met à jour les deux valeurs Supabase si nécessaire. L’opération conserve les abonnements et l’historique d’envoi utilisés par le relais.

```bash
sudo systemctl stop deadelustv-news.timer
sudo systemctl show deadelustv-news.service --property=ActiveState --value
# Si l’état affiché est failed, exécuter la commande suivante.
# sudo systemctl reset-failed deadelustv-news.service
sudo python3 -B scripts/reconfigurer-relais-news.py --apply
sudo python3 -B scripts/reconfigurer-relais-news.py
```

Lorsque l’équipe souhaite reprendre la diffusion, relancer la minuterie. Elle peut envoyer les articles encore inédits au prochain cycle.

```bash
sudo systemctl start deadelustv-news.timer
```
