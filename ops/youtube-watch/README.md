# Relais horaire de la surveillance YouTube

Le relais couvre les créneaux où GitHub Actions ne démarre pas son contrôle planifié. Il n’accède ni au VPS, ni à YouTube, ni au fichier publié. La collecte OVH, les Shorts et les opérations manuelles existantes restent indépendants. La présence de ces fichiers dans le dépôt ne signifie pas que le relais est actif.

| Minute | Responsable | Action |
| --- | --- | --- |
| 17 | OVH | Collecte habituelle. Le marqueur de succès est mis à jour même si la vidéo est identique. |
| 47 | GitHub | Le workflow [refresh-youtube.yml](../../.github/workflows/refresh-youtube.yml) contrôle le dernier succès, la tâche et le service cron. |
| 52 | Cloudflare | Lecture des exécutions créées depuis la minute 47 sur `main`. Si aucune surveillance n’est visible, demande unique à GitHub de lancer `watch`. |
| 57 | Cloudflare | Nouvelle lecture. Si aucun succès n’est confirmé, le Worker termine en erreur dans les journaux Cloudflare, sans nouvel envoi. |

Le Worker utilise les minutes UTC. Il ne prend en compte que les exécutions planifiées et les lancements manuels intitulés `YouTube / watch`. Garder ce nom synchronisé avec le workflow. Un contrôle en attente ou en cours ne justifie pas un doublon. Une erreur GitHub peut déjà avoir déclenché le secours. Le statut final reste alors en erreur pour signaler le retard.

La tâche GitHub existante peut actualiser le JSON en secours si la tâche OVH est désactivée ou si le contrôle de santé échoue, notamment après plus de 90 minutes sans succès. Un VPS inaccessible empêche toujours la publication du secours. Le relais dépend de la disponibilité de l’API et des exécutants GitHub.

## Mise en service ultérieure

1. Vérifier la PR, puis la publication sur `main` via le circuit GitHub habituel. Le filtre de déploiement OVH exclut les fichiers du relais. Une modification du site ou des collecteurs dans le même envoi déclenche toujours le déploiement. Aucun changement de crontab ni aucune réinstallation de la collecte ne sont requis.
2. Relier un Worker distinct au dépôt via Workers Builds, branche de production `main`, dossier `ops/youtube-watch`. Conserver le fichier de configuration versionné, la migration SQLite du Durable Object, les journaux et les adresses publiques désactivées. Réserver le déploiement à la branche de production. Ne pas exposer de secret aux préversions.
3. Définir uniquement dans les secrets d’exécution du Worker `YOUTUBE_ACTIONS_TOKEN`. Utiliser une autorisation GitHub fine limitée à ce seul dépôt, avec Actions en écriture et une expiration suivie. Ce droit autorise aussi d’autres opérations Actions dans le dépôt. Restreindre l’administration du Worker et révoquer le jeton à son retrait. Ne transmettre aucune clé SSH, clé YouTube ou valeur de jeton dans le code ou les journaux.
4. Après propagation des déclencheurs, vérifier un créneau naturel dans les journaux Cloudflare et dans [GitHub Actions](https://github.com/DeadelusTV/deadelusTV/actions/workflows/refresh-youtube.yml). En cas de manque à la minute 47, rechercher une exécution `workflow_dispatch` de `watch` sur `main`. Confirmer le résultat à la minute 57 et l’absence de collecte GitHub quand OVH est sain. Aucun message externe d’alerte n’est configuré par ces fichiers.

## Limites et diagnostic

Le Durable Object ne garde que l’heure UTC de la dernière réservation. La transaction précède l’envoi. Une réponse perdue ou un refus n’entraîne aucun renvoi automatique. Si l’historique est incomplet, le relais signale une erreur et s’abstient. Un lancement natif de GitHub arrivé après la demande Cloudflare peut encore produire un second contrôle. Le verrou de planification GitHub commun sérialise les opérations OVH. Le relais ne garantit pas une exécution à la seconde.

En cas d’erreur à la minute 57, examiner d’abord l’historique GitHub et la file commune, puis les journaux du Worker et l’expiration de l’autorisation. Le mode GitHub `status` permet un contrôle sans lancer de collecte. Ne pas forcer une seconde tentative si le résultat de la première est incertain. Pour retirer le relais, supprimer ses déclencheurs par une modification versionnée, publier via GitHub puis révoquer l’autorisation dédiée. Ne pas utiliser `disable`, qui vise la tâche OVH.

## Tests locaux hors réseau

Depuis la racine du dépôt, avec Node et Bash disponibles, exécuter `node --test tests/youtube-watch.test.mjs`, puis `python -B -m unittest discover -s tests -p 'test_home_videos.py'`. Le test de verrouillage Linux est réservé à un système POSIX. Aucun secret ni déploiement requis.

[Planification Cloudflare](https://developers.cloudflare.com/workers/configuration/cron-triggers/) · [Lancement d’un workflow GitHub](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event) · [File des exécutions GitHub](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
