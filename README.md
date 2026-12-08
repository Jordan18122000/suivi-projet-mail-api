# Suivi Projet Mail API

## Besoin

Les informations utiles au suivi d’un projet sont dispersées dans les e-mails. L’équipe doit pouvoir identifier les actions à traiter, savoir de qui elle attend une réponse et retrouver le message d’origine.

## Réponse proposée

| Besoin | Ce que fournit l’API |
|---|---|
| Regrouper les échanges | Classement par code projet dans l’objet ou le corps, avec rattachement au fil en l’absence de code. Les messages ambigus ou sans projet passent en revue manuelle. |
| Comprendre où en est le projet | Fiche avec décisions, actions, échéances et mails associés. Les décisions et actions renvoient à leur mail source. |
| Traiter les urgences | Actions ouvertes triées par échéance, avec responsable, motif de priorité et interlocuteur attendu. |
| Suivre un engagement | Une échéance dépassée déclenche une alerte. Si le fournisseur répond avec le plan, une confirmation permet de clôturer l’action. |
| Suivre le temps passé | Saisie du temps réel en minutes. L’estimation utilise la médiane des autres actions de même type lorsqu’il existe des durées saisies, avec une valeur initiale par action. |

## Périmètre de la démo

FastAPI et SQLite tournent localement avec deux projets fictifs, Atlas et Orion. Le scénario initialise les décisions et les actions. Les imports classent les messages et une règle propre au scénario détecte la réponse du fournisseur par projet, fil, expéditeur et formulation du message. L’utilisateur valide la réception du plan.

L’extraction générale d’actions et de décisions, la connexion Microsoft 365 et l’authentification restent à développer. Le jeu initial contient une action par type et montre donc surtout la saisie du temps réel.

## Démarrage dans VS Code

Prérequis de la démo : Python 3.11+ avec SQLite 3.35+.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app:app --reload
```

Sur macOS ou Linux, créer l’environnement avec `python3 -m venv .venv` et exécuter les deux dernières commandes avec `.venv/bin/python`.

Ouvrir [Swagger](http://127.0.0.1:8000/docs) pour tester l’API. Les données sont créées au premier démarrage dans `data/demo.sqlite3`. Pour rejouer la démo sur une base neuve, définir `SPM_DB` vers un nouveau fichier avant de relancer. Exemple PowerShell : `$env:SPM_DB = "data/demo-2.sqlite3"`.

## Scénario de présentation

| Action | État de travail | Échéance | Affichage suggéré |
|---|---|---|---|
| Recevoir le plan fournisseur | En attente | Dépassée de deux jours au démarrage | Rouge, avec « En attente du fournisseur » et proposition de relance |
| Envoyer le devis révisé | À faire | Dans deux jours | Vert, avec responsable et date |
| Obtenir la validation client | En attente | Dans trois jours | Orange, avec interlocuteur et date |

1. Afficher `GET /actions` et ouvrir la fiche Atlas avec `GET /projects`.
2. Envoyer [le mail de réponse](examples/plan-recu.json) à `POST /mails` au format JSON. Le message rejoint Atlas grâce à son fil de discussion.
3. Recharger les actions. L’action `atlas-plan` reste en retard jusqu’à la confirmation et propose maintenant la clôture.
4. Appeler `POST /actions/atlas-plan/confirm-completion` avec `{"mail_id":"atlas-plan-recu"}`. Elle disparaît de la liste des actions ouvertes et reste dans l’historique de la fiche avec le mail de clôture.

## Contrat d’API pour l’interface

Le front peut utiliser le schéma [OpenAPI](http://127.0.0.1:8000/openapi.json) ou le fichier [openapi.json](openapi.json). Le backend autorise les origines Vite locales sur le port 5173. Pour un autre port, définir `SPM_ORIGINS` avec les origines autorisées séparées par une virgule.

| Méthode et route | Utilisation |
|---|---|
| `GET /projects` | Fiches projet avec décisions, mails et actions ouvertes ou terminées. |
| `GET /actions?include_done=true` | Tableau des actions. Sans paramètre, seules les actions ouvertes sont retournées. |
| `GET /mails?review_only=true` | Mails à classer. Sans paramètre, retourne tous les mails. |
| `POST /mails` | Import JSON. `201` à la création. Une nouvelle requête avec le même `message_id` retourne le mail déjà enregistré avec `200`. |
| `PATCH /mails/{message_id}/project` | Affecter un projet avec son identifiant fourni par `GET /projects`, par exemple `{"project_id":"ATLAS"}`, ou renvoyer en revue avec `{"project_id":null}`. |
| `POST /actions/{action_id}/confirm-completion` | Confirmer une proposition en envoyant son `mail_id`. |
| `PATCH /actions/{action_id}/actual-time` | Enregistrer ou corriger le temps passé avec `{"minutes":12}`. Entier de 1 à 1 440 minutes. |

Les erreurs métier renvoient un objet `{"detail":"…"}`. Un mail, une action ou un projet introuvable renvoie `404`. Un mail lié à une action dont on tente de modifier le projet ou une confirmation avec un mail différent de la proposition renvoie `409`. Une requête invalide renvoie `422`.

| Conditions | Affichage suggéré |
|---|---|
| `status = done` et `deadline_status = closed` | Clôturée, à afficher dans l’historique. Ces valeurs sont toujours renvoyées ensemble. |
| `deadline_status = overdue` | Rouge, avec le libellé de `status`, y compris « En attente ». |
| `deadline_status = on_track` et `status = waiting` | Orange, avec l’interlocuteur indiqué dans `waiting_on`. |
| `deadline_status = on_track` et `status = todo` | Vert, avec le responsable et l’échéance. |

Le fichier [action-fournisseur.json](examples/action-fournisseur.json) montre la réponse après import du mail et avant confirmation. `next_step` vaut `follow_up` pour une suggestion de relance, `confirm_completion` pour afficher le bouton de confirmation, ou `null`. Les dates transmises par l’API incluent le fuseau horaire.
