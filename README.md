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
├─ data/
│  ├─ i18n/                en.json (langue de base), fr.json, puis es/de/it/pt
│  └─ …                   questionnaire et préconfigs (étapes 3 et 4)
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
- Textes affichés : jamais en dur dans le JS, toujours via les fichiers de traduction.
  Seule exception assumée : le HTML porte le **texte anglais de base** (voir ci-dessous).
- CSS : variables dans `tokens.css`, aucun style en ligne (la CSP l'interdit).
- JS : modules ES, `textContent` pour toute donnée utilisateur, jamais `innerHTML`.
- Commits : anglais, [Conventional Commits](https://www.conventionalcommits.org/)
  (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `chore:`), une intention par commit.
- Branche principale : `main`. Pas de force push, jamais de secret dans le dépôt.

## Internationalisation

L'**anglais est la langue de base** : le HTML contient le texte anglais balisé
(`data-i18n`), remplacé dès le chargement par la langue du visiteur. Le français
est une traduction comme les autres (`data/i18n/fr.json`).

Ordre de choix de la langue :

1. `?lang=xx` dans l'URL (lien partageable) ;
2. le choix mémorisé dans le navigateur ;
3. la langue du navigateur si elle est gérée ;
4. l'anglais.

Comportements garantis :

- si un fichier de traduction manque ou ne se charge pas, la page reste en anglais,
  sans message d'erreur visible (avertissement dans la console uniquement) ;
- l'attribut `lang` de `<html>` suit la langue appliquée ;
- `<noscript>` est en anglais : il ne peut pas être traduit sans JavaScript ;
- les nombres, dates et montants passent par `Intl` (`formatNumber`, `formatDate`,
  `formatCurrency` dans `assets/js/i18n.js`).

**Pas de clignotement d'anglais.** Deux scripts classiques chargés dans `<head>`
(`theme-boot.js`, `lang-boot.js`) s'exécutent avant le premier rendu : ils
appliquent le thème et choisissent la langue. Si le visiteur a besoin d'une autre
langue que l'anglais, `lang-boot.js` masque la page (`html[data-i18n-pending]`)
le temps de la traduction, puis `i18n.js` la révèle. Un minuteur de sécurité de
2,5 s la révèle de toute façon si le module ne s'exécute pas : jamais d'écran
blanc. Aucun script en ligne, donc la CSP reste intacte.

Ajouter une langue :

1. créer `data/i18n/xx.json` en copiant les clés de `en.json` ;
2. ajouter `"xx"` dans `SUPPORTED_LANGUAGES`, à la fois dans `assets/js/i18n.js`
   et dans `assets/js/lang-boot.js` (les deux listes doivent rester identiques) ;
3. lancer `node tools/check-i18n.mjs` pour vérifier que les clés sont complètes.

## Vérifier les traductions

```powershell
node tools/check-i18n.mjs
```

Le script compare chaque langue à l'anglais, signale les clés manquantes ou
inconnues, et vérifie que toutes les clés utilisées dans le HTML existent.
Il n'ajoute aucune dépendance et n'est jamais déployé.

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
- [x] Étape 2 — Internationalisation (anglais de base + français)
- [ ] Étape 3 — Moteur du questionnaire
- [ ] Étape 4 — Contenu du questionnaire (étapes A à H)
- [ ] Étape 5 — Récapitulatif et exports
- [ ] Étape 6 — Pages légales et confidentialité
- [ ] Étape 7 — Sécurité et revue finale
- [ ] Étape 8 — Autres langues
- [ ] Étape 9 — Tests et finitions
- [ ] Étape 10 — Déploiement

## Note de développement

Ajouter une langue ne demande aucune modification du HTML : un fichier JSON de
plus, deux listes de codes à compléter, et `node tools/check-i18n.mjs` pour
vérifier. L'espagnol, l'allemand, l'italien et le portugais arrivent à l'étape 8.