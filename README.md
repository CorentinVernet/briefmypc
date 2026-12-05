# BriefMyPC

Site statique gratuit qui aide un particulier à décrire ses besoins informatiques
et à produire une **fiche claire à remettre à un monteur ou à une boutique**.
Le site ne vend rien, ne cite aucun composant précis et ne transmet aucune donnée :
tout se passe dans le navigateur.

- Adresse prévue : `briefmypc.com`
- Licence : MIT
- Aucun backend, aucune base de données, aucun compte.

## Stack

| Élément | Choix |
|---|---|
| HTML / CSS / JS | Vanilla, modules ES, **aucune étape de build** |
| Dépendances | Aucune pour l'instant (volontairement) |
| Données | Fichiers JSON statiques dans `data/` |
| Traductions | i18n maison, un JSON par langue (étape 2) |
| PDF | Feuille de style d'impression + « Enregistrer en PDF » |
| Stockage | `localStorage`, effaçable depuis l'interface |
| Hébergement | Cloudflare Pages (site statique) |

## Structure

```
.
├─ index.html              coquille de l'application (accueil pour l'instant)
├─ 404.html                page d'erreur
├─ _headers                CSP et en-têtes de sécurité (Cloudflare Pages)
├─ assets/
│  ├─ css/                 tokens, base, layout, composants
│  ├─ js/                  thème, application, puis moteur du questionnaire
│  └─ icons/               icônes SVG auto-hébergées
├─ data/                   questionnaire, préconfigs, traductions (étapes 2 à 4)
├─ docs/                   cadrage, sécurité, déploiement
├─ tools/                  scripts de vérification locaux (non déployés)
└─ README.md
```

## Tester en local

Les modules ES et `fetch()` ne fonctionnent pas en `file://` : il faut un petit
serveur HTTP local. Deux options sans rien installer de lourd :

```powershell
# Option A — Python (souvent déjà présent)
python -m http.server 8000

# Option B — Node.js
npx --yes serve@latest -l 8000 .
```

Puis ouvrir <http://localhost:8000>.

> Si le port 8000 est déjà occupé, prenez-en un autre (`8090` par exemple).
> Le serveur local ne sert qu'au développement : il n'y a **aucune** requête
> vers un tiers, vérifiable dans l'onglet « Réseau » du navigateur.

## Conventions

- Code, commentaires, noms de variables et de fichiers, clés JSON : **anglais**.
- Textes affichés : jamais en dur dans le HTML ou le JS, toujours via les fichiers de traduction (à partir de l'étape 2).
- CSS : variables dans `tokens.css`, aucun style en ligne (la CSP l'interdit).
- JS : modules ES, `textContent` pour toute donnée utilisateur, jamais `innerHTML`.
- Commits : anglais, [Conventional Commits](https://www.conventionalcommits.org/)
  (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `chore:`), une intention par commit.
- Branche principale : `main`. Pas de force push, jamais de secret dans le dépôt.

## Sécurité (en place dès l'étape 1)

- CSP stricte dans `_headers` : `default-src 'self'`, pas d'`unsafe-inline`, pas d'`unsafe-eval`.
- `connect-src 'self'` : seule la lecture de `data/*.json` sur le même domaine est
  autorisée ; aucun tiers joignable (écart documenté dans `docs/cadrage.md`).
- `frame-ancestors 'none'`, `base-uri 'none'`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictive, COOP/CORP.
- HSTS : géré par Cloudflare côté hébergement (à vérifier à l'étape 10).

## Avancement

- [x] Étape 0 — Cadrage (voir `docs/cadrage.md`)
- [x] Étape 1 — Squelette du projet
- [ ] Étape 2 — Internationalisation
- [ ] Étape 3 — Moteur du questionnaire
- [ ] Étape 4 — Contenu du questionnaire (étapes A à H)
- [ ] Étape 5 — Récapitulatif et exports
- [ ] Étape 6 — Pages légales et confidentialité
- [ ] Étape 7 — Sécurité et revue finale
- [ ] Étape 8 — Autres langues
- [ ] Étape 9 — Tests et finitions
- [ ] Étape 10 — Déploiement

## Note de développement

Les textes de l'accueil sont provisoires et en français, en attendant le mécanisme
de traduction de l'étape 2. Ils seront déplacés dans `data/i18n/fr.json`.