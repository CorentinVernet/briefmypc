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
| Dépendances | pdf-lib 1.17.1 (MIT, auto-hébergée, chargée seulement à la demande de PDF) ; rien d'autre |
| Données | Fichiers JSON statiques dans `data/` |
| Traductions | i18n maison, un JSON par langue (étape 2) |
| PDF | Feuille de style d'impression + « Enregistrer en PDF » |
| Stockage | `localStorage`, effaçable depuis l'interface |
| Hébergement | Cloudflare Workers (fichiers statiques) |

## Structure

```
.
├─ index.html              accueil + questionnaire + récapitulatif (routes en #)
├─ privacy.html            page Confidentialité
├─ legal.html              page Mentions légales (avec TODO à compléter)
├─ 404.html                page d'erreur
├─ _headers                CSP et en-têtes de sécurité (Cloudflare Workers)
├─ wrangler.jsonc          configuration du déploiement (dossier publié, page 404)
├─ .assetsignore           fichiers jamais publiés (docs, tools, README, LICENSE)
├─ assets/
│  ├─ css/                 tokens, base, layout, composants, formulaire, fiche, impression
│  ├─ js/                  thème, i18n, routeur, stockage, moteur du questionnaire
│  └─ icons/               icônes SVG auto-hébergées
├─ data/
│  ├─ questionnaire.json   étapes, sections, champs (données = contenu)
│  ├─ presets.json         préconfigs et fourchettes de budget
│  ├─ i18n/                en.json (langue de base), fr.json, puis es/de/it/pt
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

Langues disponibles : **en** (base), **fr**, **es**, **de**, **it**, **pt**.
Les traductions espagnole, allemande, italienne et portugaise ont été écrites
pour ce projet : une relecture par un locuteur natif est recommandée avant
publication (le portugais suit l'usage brésilien, à confirmer).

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

1. créer `data/i18n/xx.json` en copiant les clés de `en.json` (dont `meta.selfName`) ;
2. ajouter `"xx"` dans `SUPPORTED_LANGUAGES`, à la fois dans `assets/js/i18n.js`
   et dans `assets/js/lang-boot.js` (les deux listes doivent rester identiques) ;
3. ajouter l'entrée `{ "code": "xx", "name": "…" }` dans `data/i18n/languages.json` :
   c'est ce petit fichier qui remplit le sélecteur, pour ne pas télécharger les six
   traductions à chaque page ;
4. lancer `node tools/check-i18n.mjs` : il contrôle les clés, la liste des langues et
   la cohérence des trois listes de codes.

## Moteur du questionnaire

Tout le contenu vit dans `data/questionnaire.json` : le moteur ne connaît aucun
libellé. Une étape contient des sections, une section contient des champs.

```json
{
  "id": "contact",
  "titleKey": "questionnaire.contact.title",
  "sections": [
    {
      "id": "identity",
      "requireOneOf": ["email", "phone"],
      "fields": [
        { "id": "email", "type": "email", "labelKey": "…", "maxLength": 120 }
      ]
    }
  ]
}
```

Types de champs disponibles : `text`, `email`, `tel`, `number`, `textarea`,
`radio`, `checkbox-group`, `select`, `slider`, `repeat`.

Règles générales :

- `required: true` rend le champ obligatoire ; `unknownAllowed: false` retire
  l'option « Je ne sais pas » (réservée au nom et aux coordonnées) ;
- `helpKey` ajoute une aide dépliable accessible au clavier (`<details>`), sans
  info-bulle qui disparaît au toucher ; `helpLink` ouvre une source externe avec
  `rel="noopener noreferrer"` ;
- `requireOneOf` impose au moins un champ rempli parmi une liste (ex. e-mail ou
  téléphone) ;
- `maxLength`, `min`/`max` et le format e-mail/téléphone sont vérifiés côté
  navigateur, avec des messages traduits.

Comportements :

- **Routes** : `#/` accueil, `#/questionnaire` reprend là où le visiteur s'est
  arrêté, `#/step/<id>` ouvre une étape précise. Le bouton « Précédent » du
  navigateur fonctionne.
- **Progression** : conservée dans `localStorage` (clé `briefmypc.answers`,
  versionnée), effacée après **30 jours** sans activité ou sur demande.
- **« Je ne sais pas »** est une réponse à part entière : le champ est désactivé
  et l'étape peut être validée.
- **Validation** : les erreurs s'affichent sous le champ concerné, le focus va sur
  le premier champ en erreur, et un message `aria-live` annonce le problème.
- **Rien n'est envoyé** : `fetch` ne lit que `data/*.json`, sur le même domaine.

Le contenu réel couvre les étapes A à G du brief : coordonnées, usages,
préconfiguration, personnalisation, périphériques, budget et remarques. L'étape H
(récapitulatif et export) arrive à l'étape 5 du projet.

Deux mécanismes supplémentaires :

- **Affichage conditionnel** : un champ peut porter
  `"showIf": { "any": [{ "field": "primary", "in": ["gaming"] }] }`. Clauses
  supportées : `in`, `equals`, `not`, `containsAny`. Un champ masqué n'est ni
  validé ni exporté, et son erreur éventuelle est effacée.
- **Préconfiguration** : le champ de type `preset` affiche les préconfigs de
  `data/presets.json` (`nameKey`, `summaryKey`, fourchette, `values`). Choisir une
  préconfig remplit les réponses de l'étape indiquée par `applyToStep`, **uniquement
  là où le visiteur n'a encore rien répondu** : un choix délibéré n'est jamais
  écrasé.

## Préconfigs et fourchettes

`data/presets.json` contient six profils (bureautique, jeux 1080p, jeux 1440p,
création, programmation, streaming) avec une fourchette indicative et des niveaux
de besoin. Le fichier porte `updatedAt`, affiché au visiteur, et un avertissement
permanent : *« Fourchette indicative : les prix du matériel varient. Le monteur
vous donnera un devis précis. »*

Les valeurs sont **provisoires** (celles du brief) et doivent être validées par un
monteur avant publication ; elles se modifient dans ce seul fichier, sans toucher
au code ni aux traductions.

## Récapitulatif et exports (étape H)

La route `#/summary` affiche la fiche : une section par étape, chaque valeur
traduite (options, préconfigs, montants, écrans), avec un lien « Modifier » qui
ramène directement à l'étape concernée.

| Action | Fonctionnement |
|---|---|
| **Télécharger le PDF** | généré dans le navigateur avec **pdf-lib** (auto-hébergée, chargée à la première demande) : A4, texte réel, accents corrects, nom de fichier `briefmypc-sheet-AAAA-MM-JJ.pdf` sans donnée personnelle. |
| **Partager** | `navigator.share()` avec le **fichier PDF** quand le navigateur le permet (téléphones) ; sinon le bouton reste masqué et le téléchargement prend le relais. |
| **Imprimer** | feuille de style d'impression (`print.css`) : A4, noir sur blanc, sans fond ni image, pour le papier. |
| **E-mail** | lien `mailto:` sans destinataire. Si la fiche dépasse ~1 800 caractères encodés, le texte complet part dans le presse-papiers et le message reste court, avec la consigne de joindre le PDF déjà téléchargé. |
| **Copier le texte** | `navigator.clipboard.writeText`, avec repli sur `execCommand("copy")` si l'API n'est pas disponible. |
| **Effacer mes données** | bouton dans la fiche **et** dans le pied de page, avec confirmation native, puis purge du `localStorage` et retour à l'accueil. |

La fiche porte la date de création et la mention « Document de besoins, non
contractuel ». Aucun HTML n'est construit à partir de la saisie : tout passe par
`textContent`, y compris dans le récapitulatif.

## Pages légales et confidentialité

Deux pages statiques, accessibles depuis le pied de page de toutes les pages :

- **`privacy.html`** — ce qui est stocké (réponses, thème, langue), où (navigateur),
  combien de temps (30 jours ou effacement manuel), ce qui n'est pas fait (cookies,
  statistiques, publicité, compte, requête tierce), ce qu'il advient de la fiche
  exportée, journaux de l'hébergeur, effacement, droits, contact.
- **`legal.html`** — éditeur, contact, directeur de la publication, hébergeur
  (Cloudflare, Inc.), propriété intellectuelle (MIT), données personnelles, cookies.

**Points à compléter par Corentin avant publication** (visibles en pointillés ambre
sur les pages, balises `TODO(Corentin)`) :

| Emplacement | À fournir |
|---|---|
| `legal.html` — directeur de la publication | nom à afficher |
| `privacy.html` — journaux de l'hébergeur | durée de conservation à confirmer |
| `privacy.html` — droits | relecture de la formulation |
| `legal.html` — bas de page | relecture générale avant mise en ligne |

Aucun texte juridique n'a été rédigé d'office : la structure est là, les
formulations restent à valider par Corentin (ou par un professionnel).

## Vérifier les traductions

```powershell
node tools/check-i18n.mjs
```

Trois vérificateurs autonomes: `check-i18n.mjs` (traductions), `check-security.mjs` (motifs dangereux), `check-a11y.mjs` (contrastes et structure).

Le script compare chaque langue à l'anglais, signale les clés manquantes ou
inconnues, et vérifie que toutes les clés utilisées dans le HTML existent.
Il n'ajoute aucune dépendance et n'est jamais déployé.

## Sécurité

La revue complète, les résultats de tests et la liste de vérification avant
publication sont dans [`docs/securite.md`](docs/securite.md).

- CSP stricte dans `_headers` : `default-src 'self'`, pas d'`unsafe-inline`, pas d'`unsafe-eval`.
- `connect-src 'self'` : seule la lecture de `data/*.json` sur le même domaine est
  autorisée ; aucun tiers joignable (écart documenté dans `docs/cadrage.md`).
- `frame-ancestors 'none'`, `base-uri 'none'`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictive, COOP/CORP,
  `X-Permitted-Cross-Domain-Policies: none`.
- `Strict-Transport-Security: max-age=31536000; includeSubDomains` (Cloudflare peut
  aussi le gérer dans son tableau de bord).
- Contrôle automatisé : `node tools/check-security.mjs` (motifs d'injection,
  scripts/styles en ligne, ressources externes, secrets).

## Référencement (SEO)

- `robots.txt` autorise tout et pointe vers le sitemap.
- `sitemap.xml` liste les trois pages indexables (`/`, `privacy.html`, `legal.html`).
  Le questionnaire et la fiche utilisent des routes en `#` : elles ne sont pas
  des pages distinctes pour un moteur de recherche, c'est volontaire.
- Chaque page porte une URL canonique, des balises **Open Graph** (titre,
  description, image 1200 × 630) et une carte Twitter.
- L'image de partage `assets/img/og.png` est **auto-hébergée** : aucun service
  externe, conformément à la règle « aucune requête vers un tiers ».
- Pas de données structurées JSON-LD : elles exigeraient un `<script>` en ligne,
  que la CSP bloque.
- Après déploiement : déclarer le site dans Search Console et y soumettre
  `https://briefmypc.com/sitemap.xml`.

## Déploiement

Le site est servi par **Cloudflare Workers** (fichiers statiques) :
<https://briefmypc.corentin-informatique89.workers.dev/>.

La procédure pas à pas (publication avec `wrangler`, domaine `briefmypc.com`,
HTTPS, vérification des en-têtes, retour arrière) est dans
[docs/deploiement.md](docs/deploiement.md). `wrangler.jsonc` déclare le dossier
publié et `.assetsignore` tient `docs/`, `tools/`, `README.md` et `LICENSE` hors
de ce qui est en ligne.

Le site est un dossier statique : aucun build, aucun dossier de sortie à configurer au-delà de la racine du dépôt.

## Avancement

- [x] Étape 0 — Cadrage (voir `docs/cadrage.md`)
- [x] Étape 1 — Squelette du projet
- [x] Étape 2 — Internationalisation (anglais de base + français)
- [x] Étape 3 — Moteur du questionnaire (moteur + étapes de démonstration)
- [x] Étape 4 — Contenu du questionnaire (étapes A à G, aides, préconfigs)
- [x] Étape 5 — Récapitulatif et exports (PDF, impression, e-mail, copie, effacement)
- [x] Étape 6 — Pages légales et confidentialité (TODO à compléter)
- [x] Étape 7 — Sécurité (CSP finale, revue du code, liste de vérification)
- [x] Étape 8 — Autres langues (es, de, it, pt)
- [x] Étape 9 — Tests et finitions (voir `docs/tests.md`)
- [ ] Étape 10 — Déploiement (guide prêt, mise en ligne à faire par Corentin)

## Note de développement

Ajouter une langue ne demande aucune modification du HTML : un fichier JSON de
plus, deux listes de codes et une entrée dans `data/i18n/languages.json`, puis
`node tools/check-i18n.mjs` pour vérifier.