# Livraison ciblée du Carnet Phasmophobia

Ce workflow GitHub Actions livre uniquement `phasmo-journal-release` sur `eodtxlhnfzyapkyvvxdi` (`develop/frozen`). Ce projet héberge les contenus officiels du Carnet. La mise à jour peut être préparée pendant que la PR Site #60 reste ouverte.

## Circuit GitHub

- Le workflow est manuel et son exécution est limitée au premier passage d’un déclenchement depuis `main`, dans le dépôt `DeadelusTV/deadelusTV`. Les deux opérations autorisées, la cible Supabase et le chemin source sont fixes. La version Supabase active est le seul autre paramètre saisi. GitHub sérialise les opérations sur cette Edge et ne les interrompt pas lorsqu’une autre est prévue.
- Le filtre `paths-ignore` du déploiement OVH contient les six chemins exacts de cette PR technique. Une fusion qui ne contient que ces six chemins ne lance pas OVH. Tout push vers `main` contenant aussi un changement du site ou un autre fichier conserve le déclenchement habituel. Le déclenchement manuel OVH reste disponible, y compris après un changement isolé de son fichier de workflow.
- Configurer **Settings → Environments → `phasmo-journal-release-test`** avant le premier lancement. Dans **Deployment branches and tags**, sélectionner uniquement la branche `main`, sans règle de tag. Désigner un réviseur de livraison, activer la prévention d’autoapprobation et désactiver le contournement administrateur. Placer `SUPABASE_ACCESS_TOKEN` uniquement dans les secrets de cet environnement, sans homonyme au niveau dépôt ou organisation. Le jeton Supabase doit expirer et n’accéder qu’à ce projet avec la permission **Edge Functions · Read-write**. Le renseigner directement dans GitHub.

## Opérations

| Choix | Commit Site | SHA-256 LF de `index.ts` |
| --- | --- | --- |
| `livrer` | `41edb0753bfe0f7a5253cf76978ba0398770cc35` | `1726172fae7648b4175a0f5a4884d8713c1cd892671d34f207652701368e1e46` |
| `restaurer-v20` | `a289b94e79e94274498177bfaf469e1e225dd538` | `04b56625521f93dcf1c81409c190a2c2476f0940fdbec33a11a48da693d69ebe` |

1. Avant chaque lancement et approbation, relever la version et le contenu de l’Edge active, les références de conservation, le heartbeat et les retenues. Confirmer `verify_jwt=true`, runtime officiel fermé, absence de réservation et absence de publication en cours. Vérifier qu’aucune livraison antérieure n’est incertaine. Si une opération concurrente ou un écart est observé, attendre sa résolution avant de lancer un job.
2. Dans **Actions → Livrer la fonction Edge Phasmophobia → Run workflow**, sélectionner `main`, l’opération validée et la version Supabase active relevée. Le job extrait `index.ts` du seul commit épinglé pour ce choix et vérifie son SHA-256 LF avant mise à disposition du jeton. Il revérifie les octets avant l’envoi. Le contrôle GET des métadonnées refuse une fonction absente, inactive, une version divergente ou un JWT désactivé. Le job envoie une seule requête POST multipart documentée à l’API Supabase, avec un seul fichier et `verify_jwt=true`. L’appel est effectué dans GitHub Actions. Les réponses HTTP ne sont pas journalisées. Le script ne renvoie que les métadonnées de confirmation validées.
3. Relire ensuite la version active, les octets de l’Edge, `verify_jwt=true` et l’état des autres fonctions. Contrôler les origines et les refus JWT, le `status` historique sous Twitch, le refus du transport officiel sous Admin MFA et la RPC PostgREST à `false`. Comparer les références protégées, la garde de publication et le heartbeat. Limiter les sondes applicatives à `status`. Aucune opération de publication du Carnet ou de bascule SQL n’entre dans ce circuit.
4. Après une erreur suivant l’envoi, une réponse perdue ou une annulation, relire l’état réel avant toute décision. Le bouton de relance d’un run GitHub ne peut pas soumettre la requête une seconde fois. Ne pas déclencher un autre run tant que le résultat précédent reste inconnu. Le retour arrière est un nouveau lancement manuel autorisé, sous garde fermée et sans réservation. Sélectionner `restaurer-v20` avec la version active réellement constatée. Cette opération restaure le code exact de la v20. Le compteur de versions Supabase peut avancer.

## Qualification locale

Exécuter `node --test tests/deploy-phasmo-journal-release.test.mjs` dans un clone contenant les deux commits. Les tests vérifient les sources Git, le multipart, les deux opérations, les gardes, la perte de réponse et la matrice des chemins OVH. Le réseau Supabase est simulé et le jeton est fictif. Le manifeste contient les empreintes LF des cinq autres fichiers de la PR. La présence effective des réglages GitHub et le comportement hébergé seront contrôlés lors d’une intervention autorisée.

Documentation primaire [API Supabase de déploiement](https://supabase.com/docs/reference/api/v1-deploy-a-function) · [Jetons à portée limitée](https://supabase.com/docs/guides/platform/personal-access-tokens) · [Protections des environnements GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · [Filtres des workflows GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onpushpull_requestpull_request_targetpathspaths-ignore).
