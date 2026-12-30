# Contact et suivi des demandes — 5 novembre 2026

Le lien **Contact** apparaît dans le pied de page du DCG et du site général de test. La FAQ du DCG reste dans son pied de page et disparaît du profil et du menu du pseudo. Ce menu donne accès à **Mes demandes**.

## Envoyer une demande

Une connexion Twitch est obligatoire. Le formulaire demande **Je suis Viewer / Streamer**, puis **Le site / Le TCG**.

- Site : Phasmophobia, Crewmong Us, Pavillon noir.
- TCG : booster, Constellation, Laboratoire, échanges et/ou marché, bug, autre.
- Dans les deux rubriques : Suggestions et Contester une suspension / sanction.
- Pour un Streamer et un sujet TCG : **Demande pour débloquer mon DCG**.

Le choix Viewer / Streamer qualifie le message. Il n’attribue aucun rôle, ne débloque pas de DCG et ne change pas le minimum de cartes Viewer. Pour demander le retrait d’une carte, choisir **Le DCG → Autre**. Le raccourci du profil préremplit le sujet et le message. L’envoi conserve la carte.

### Communauté concernée · E1, reprise locale du 29 décembre 2026

Dans le formulaire du portail, le champ facultatif **Communauté concernée** apparaît après le choix **Le DCG**. Saisir au moins deux caractères du pseudo Twitch ou du nom du DCG, puis sélectionner une proposition à la souris, au toucher ou avec les flèches et Entrée. Échap ferme les suggestions ou annule la recherche en cours. Effacer le champ permet d’envoyer une demande générale. Modifier la recherche ou choisir **Le site** annule la sélection et conserve le message.

La liste contient au maximum huit résultats issus de l’annuaire public, des inscriptions actives de la personne et des chaînes dont elle est propriétaire vérifiée. Le serveur contrôle le compte et le choix à l’envoi. Le pseudo et le nom du DCG à cette date apparaissent dans le détail de la demande. L’équipe peut filtrer la boîte de réception par communauté. Le streamer ne reçoit ni copie ni accès au ticket par ce rattachement.

Les **échanges privés** font l’objet d’un fil distinct, ouvert par l’administration centrale depuis la vue d’ensemble du DCG. Le propriétaire répond dans **Espace Streamer → Messages privés de l’administration**. Le volet est fermé à l’arrivée. Le compteur indique les messages non lus par ce compte. La conversation reste dans le jeu et le panneau, sans diffusion sur Twitch.

Les fonctions de recherche et d’envoi proviennent des migrations TCG `20261228232000_admin_streamer_messages.sql` et `20261228232500_contact_community.sql`. Le filtre du panneau dédié utilise aussi `site-support-archives/search.sql`. Ces dépendances existent déjà sur TEST. Le complément du portail n’ajoute aucune migration. Les notifications propres au portail sont conservées.

Le 29 décembre, la branche Contact a repris le [lot 05.3 du portail](https://github.com/DeadelusTV/deadelusTV/pull/206). Les essais locaux couvrent le changement de compte, les suggestions tardives, le choix facultatif et la reprise avec la même référence. Sur une base jetable, la perte simulée de la première réponse a donné un seul ticket après deux tentatives. Le propriétaire du DCG n’a reçu aucun message et n’a pas pu lire le ticket. Après publication sur TEST, vérifier avec des comptes de recette le formulaire, le filtre du panneau dédié et le parcours de réponse puis d’archivage.

## Conversation et suivi

### Cloche du site · 28 décembre 2026

Modification testée en local sur `codex/notifications-lecture-suppression`. La cloche affiche une ligne par demande concernée et par type d’alerte. Un clic sur la ligne ouvre la conversation correspondante. **Marquer comme lue** garde la ligne dans la cloche et la retire du compteur. **Supprimer** retire la ligne, même si elle est encore non lue. Une nouvelle réponse peut déclencher une nouvelle alerte.

Ces actions restent propres au compte connecté. Elles laissent intacts les messages, le statut des demandes, leurs indicateurs de lecture et les compteurs de travail de l’équipe. Le signal « Une intervention est requise. » reste réservé aux comptes habilités, sans détail ni lien. Chaque personne peut le lire ou le supprimer sans traiter les retraits en attente.

La migration `20261228090000_notification_actions.sql` du dépôt TCG ajoute la commande `site_notifications`. Installer la migration avant les interfaces lors de la publication via GitHub. Les essais locaux utilisent des comptes fictifs.

### Historique des demandes

Le demandeur retrouve ses conversations dans **Mes demandes**, avec leur statut, les réponses non lues, l’historique paginé et un champ pour répondre. Il peut fournir les précisions demandées par l’équipe. Une réponse à une demande résolue la remet en cours. Le panneau affiche les réponses non lues dès la connexion et les vérifie discrètement pendant une session active. La conversation ouverte propose une actualisation qui conserve le brouillon.

Les demandes sont liées au compte Twitch et communes aux deux sites : elles sont accessibles après connexion au même compte sur chaque origine. Les notes internes et les historiques administratifs ne sont jamais retournés au demandeur. Aucun courriel ni message Twitch/Discord n’est envoyé.

## Demandes reçues sur le portail Twitch · E1.14, 30 décembre 2026

Sur le portail TEST, les personnes habilitées ouvrent **Mon compte → Demandes reçues**. Cette boîte commune est distincte de **Mes demandes**, où chaque joueur consulte ses propres conversations, et du panneau Admin dédié sous MFA.

La fiche affiche le statut, le demandeur, son profil et, le cas échéant, la communauté. Elle ne présente plus de responsable. Dans les messages et l’historique, le portail affiche « Administration » lorsque le serveur fournit le libellé technique d’un compte dédié suivi de son identifiant. Les autres noms, les textes et les traces côté serveur restent intacts.

Sous **Répondre au demandeur**, chaque case est alignée à gauche de son libellé. Cocher une option décoche l’autre. Pour envoyer une réponse ordinaire sans demander de précisions ni résoudre le dossier, laisser les deux cases décochées.

## Administration du site · fonctionnement historique du panneau V2

Le panneau **Administration du site** du menu du compte ouvre désormais la page du site de test `/admin/access-center.html`, reprise du panneau V2, avec **Gestion des accès**, **Configuration des droits** et **Demandes**. Le lien depuis le DCG ouvre ce même panneau ; la connexion Twitch doit être active sur cette origine. Les statuts sont **Nouvelles**, **En cours**, **Résolues** ; un filtre permet de retrouver les réponses de joueurs non lues. L’équipe peut répondre, demander des précisions, clôturer avec une réponse et prendre en charge une demande. Les notes de traitement sont distinctes des messages envoyés au joueur.

Les deux admins centraux déjà enregistrés au moment de la migration reçoivent une seule fois les accès fondateurs du site. Cette initialisation n’est pas une synchronisation des rôles TCG. Un administrateur du site peut attribuer ou désactiver **Traitement des demandes** ou **Administration du site** à un compte Twitch existant. Les accès fondateurs ne sont pas modifiables dans cette interface. Les droits TCG, News, carnet, Crew et Pavillon Noir restent inchangés.

Le tableau utilise les vrais comptes Twitch déjà connectés, avec une recherche pour ajouter une personne. Les deux droits Site sont actifs : traiter les demandes et administrer le site. Les colonnes Phasmo, Crew et les nouvelles permissions sont enregistrées **en préparation** ; elles ne remplacent pas les droits des modules existants. Les catégories, sous-catégories et permissions peuvent être complétées. Les fondateurs restent protégés. Une personne avec seulement le droit de traitement voit uniquement les demandes.

Les conversations sont intégrées dans l’onglet Demandes ; un changement d’onglet conserve le brouillon de réponse. Les alertes dirigent vers les nouvelles demandes ou les réponses de joueurs non lues. Contact et Mes demandes restent accessibles aux joueurs dans leur fenêtre de suivi.

## E5 · Retrait indépendant des demandes résolues

Le joueur ouvre une demande résolue sur le portail ou dans le DCG et choisit **Supprimer de mes demandes**. Il peut annuler ou confirmer le retrait de cette demande entière. Un brouillon doit être envoyé ou effacé au préalable. Le compte Twitch propriétaire est vérifié à chaque action, y compris si ce compte dispose aussi du droit Support.

Dans le panneau dédié, un Admin habilité sous MFA peut **retirer des archives de l’équipe** une demande déjà archivée. Le joueur conserve ses messages publics tant qu’il ne les retire pas de sa propre liste. Le retrait personnel ne modifie ni le classement ni les notes de l’équipe.

Le choix retenu dans la version locale est de conserver la conversation et l’historique même après les deux retraits. Une réponse du joueur rouvre la demande côté équipe. Une réponse publique de l’équipe ou une réouverture côté équipe rend le dossier visible au joueur. Une note privée, un archivage ou une restauration seuls le laissent masqué. Aucune purge automatique.

L’interface attend la révision publique renvoyée par `site_support_my_detail`. Le serveur contrôle la version et le numéro lors de l’appel à `site_support_my_remove`. Le SQL préparé et les prérequis sont décrits dans `docs/CONTACT_AND_SUPPORT.md` du dépôt TCG. Le parcours du portail est couvert par `scripts/test_contact_centre.cjs`.

## Technique et validation

- Le portail charge `public/assets/contact-centre.js` et `public/assets/contact-centre.css`. Le DCG charge ses fichiers `public/contact-centre.*`. Le panneau dédié utilise la version du dépôt Administration. Chaque hôte conserve sa navigation et ses contrôles.
- Registre du panneau V2 : `20261105062757_site_access_panel.sql` (dépôt TCG), tables privées avec RLS, commandes versionnées, reprises idempotentes et journal administratif. Aucune synchronisation des modérateurs Twitch ni activation automatique des droits de modules.
- Migration Contact : `20261105053257_site_contact_centre.sql` ; tables privées avec RLS, aucun accès direct aux données depuis le navigateur. Les fonctions publiques invoker délèguent aux fonctions privées gardées par l’identité Twitch et les rôles serveur.
- Envois et réponses utilisent une référence stable pour résister aux reprises après une réponse réseau incertaine. Le serveur limite les envois rapprochés. Les modifications de statut et de permissions vérifient une révision et sont journalisées.
- Tests PostgreSQL isolés : authentification, refus d’accès entre joueurs, catégories, idempotence, suivi et notifications, notes privées, pagination, révocation, demande Streamer sans déblocage et absence de droits automatiques.
- Tests DOM : formulaire sur les deux hôtes, reprise d’envoi, conversation, réponse, filtres non lus, permissions, changement de compte et conservation des champs pendant les rafraîchissements.

Destination du site général confirmée : **DeadelusTV/deadelusTV → developpement/tcg-attente**. Aucun déploiement du site officiel OVH n’est inclus. Le DCG de test continue sur Workers.
