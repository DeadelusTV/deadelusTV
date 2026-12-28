# DEADELUSTV — roadmap du site général

Mise à jour : 31 octobre 2026. Les états ci-dessous sont ceux du site principal `DeadelusTV/deadelusTV`. Ils ne remplacent pas les suivis propres au TCG, à Crewmong Us, à Pavillon Noir ou à Bingophobia.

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
| Déconnexion du site public, Crew et Phasmophobia (28/12/2026) | Tests sur comptes fictifs | Le bouton habituel ferme la session en cours. Seul « Déconnecter partout » dans le menu Compte ferme les sessions du même compte après confirmation. Vérification sur plusieurs appareils réels à confirmer. |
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

