# Suivi Projet Mail — front

Interface Vite + React + TypeScript pour l’API Suivi Projet Mail (contrat `openapi.json` v0.1.1).

## Démarrage dans VS Code

Prérequis : Node.js 20.19+ ou 22.12+, et le backend lancé sur `http://127.0.0.1:8000`.

```powershell
cd front
npm install
npm run dev
```

Ouvrir http://localhost:5173. Le port est fixe parce que le backend autorise ce port par défaut (`SPM_ORIGINS`).
Pour pointer vers un autre backend, copier `.env.example` en `.env.local` et modifier `VITE_API_URL`.

## Écrans

| Onglet | Routes | Contenu |
|---|---|---|
| Actions | `GET /actions` | Actions ouvertes dans l’ordre de l’API, avec l’option d’inclure les terminées. Rouge si `deadline_status = overdue`, orange si `status = waiting`, vert sinon. |
| Projets | `GET /projects`, `PATCH /mails/{id}/project` | Fiche projet : décisions avec mail source, actions ouvertes, historique, mails. « Renvoyer en revue » affiche le 409 si le mail justifie une action. |
| À classer | `GET /mails?review_only=true`, `PATCH /mails/{id}/project` | Projets candidats en boutons, autres projets dans une liste. |
| Importer un mail | `POST /mails` | JSON saisi ou chargé depuis un fichier. Distingue 201 (enregistré) et 200 (déjà connu). |

Sur chaque action :
- `next_step = follow_up` : suggestion de relance, avec un brouillon copiable (rien n’est envoyé).
- `next_step = confirm_completion` : lien vers le mail candidat et bouton qui appelle `POST /actions/{id}/confirm-completion`.
- Saisie ou correction du temps réel (1 à 1440 minutes) via `PATCH /actions/{id}/actual-time`.

Chaque référence à un mail ouvre le message d’origine. Les erreurs `BusinessError` (404, 409) et de validation (422) s’affichent sous l’élément concerné.

## Scénario de démo

1. Onglet Actions : « Recevoir le plan fournisseur » est en rouge.
2. Onglet Importer : charger `examples/plan-recu.json` du backend, puis Importer.
3. Retour sur Actions : l’action propose « Confirmer la clôture ». Cliquer, l’action disparaît des actions ouvertes et reste dans l’historique de la fiche Atlas.

## Structure

```
src/
  api.ts          appels HTTP et messages d’erreur
  types.ts        types du contrat OpenAPI
  format.ts       libellés, couleurs, dates
  context.ts      état partagé (mails, projets, rafraîchissement)
  App.tsx         onglets
  components/     ActionCard, ActionsView, ProjectsView, ReviewView, ImportView, MailDialog, MailLink
```
