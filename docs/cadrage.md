# Étape 0 — Cadrage : décisions validées

Document de référence des choix arrêtés avec Corentin avant la première ligne de code.
Toute remise en cause ultérieure passe par une question explicite.

## 1. Socle technique

- **HTML + CSS + JavaScript « vanilla », modules ES, sans étape de build.** Aucune
  dépendance, CSP stricte facile à tenir, code auditable, publication directe sur
  Cloudflare Pages.
- Alternative écartée : Preact + htm (~10 Ko) et Svelte/Astro avec build.

## 2. Organisation des données

- Questionnaire, préconfigs et traductions dans `data/*.json`, séparés de la logique.
- Une langue = un fichier JSON.
- Écrans pilotés par les données : ajouter une question ne doit pas demander de
  toucher au moteur.

## 3. Export

- **PDF** : feuille de style d'impression + « Enregistrer en PDF » du navigateur.
  Zéro kilo-octet ajouté, texte net, noir et blanc lisible.
  L'ajout ultérieur d'une bibliothèque (pdf-lib, MIT) reste possible sans changer
  d'architecture si un vrai bouton « Télécharger » devient nécessaire.
- Impression, `mailto:` (sans adresse en dur) et copie texte prévus à l'étape 5.

## 4. Stockage local

- `localStorage` sous la clé `briefmypc.theme` (préférence de thème) puis
  `briefmypc.answers` (progression).
- Bouton « Effacer mes données » visible à tout moment, avec confirmation.
- **Conservation : jusqu'à effacement manuel, ou 30 jours sans activité** (purge
  automatique au chargement). La fiche exportée n'est jamais conservée.

## 5. Langues et fiche

- Six langues : français, anglais, espagnol, allemand, italien, portugais.
  Français et anglais complets à l'étape 2, les quatre autres à l'étape 8.
- Détection via `navigator.languages`, choix manuel mémorisé.
- **Fiche non bilingue** pour l'instant : elle suit la langue du client
  (l'idée « fiche bilingue » reste dans la liste des évolutions possibles).

## 6. Sécurité : écart assumé sur `connect-src`

Le brief demandait `connect-src 'none'`. Charger `data/*.json` avec `fetch()`
est une requête de type `connect`, même vers le même domaine : avec `'none'`,
l'application ne démarre pas.

Décision : **`connect-src 'self'`**, c'est-à-dire uniquement les fichiers du site.
Aucun tiers n'est joignable, aucune donnée ne sort du navigateur. L'écart est
signalé dans `_headers`, dans ce document et dans la liste de vérification de
sécurité de l'étape 7.

## 7. Cinq points d'interprétation du brief

| Sujet | Décision |
|---|---|
| Budget (étape F) | Curseur 0 → 5 000 € (pas de 50 €) synchronisé avec un champ numérique, plus « Je n'ai pas de budget maximum » |
| « Je ne sais pas » | Partout, **sauf** nom et moyen de contact (seules données obligatoires) |
| Windows (étape D) | Trois questions séparées : système souhaité, qui fournit la licence, installation par le monteur |
| Écrans (étape E) | 1 à 3 écrans, bloc de champs (taille, résolution, fréquence) répété par écran |
| Conservation | 30 jours sans activité, ou effacement manuel |

## 8. Identité visuelle

- Direction **« Vert atelier »** : accent teal `#0F766E` en clair, `#2DD4BF` en sombre,
  accent secondaire ambre `#B45309` réservé aux badges et aides.
- Polices système uniquement, aucune police externe.
- Thème clair/sombre : réglage système par défaut, bascule mémorisée.
- Mobile first, zones tactiles ≥ 44 px, contrastes AA vérifiés.

## 9. Dépôt GitHub

- Nom : `briefmypc`, branche `main`, visibilité **publique**, licence **MIT**.
- Messages de commit en anglais, format Conventional Commits, une intention par commit.
- Auteur des commits : `Corentin VERNET <corentin.informatique89@gmail.com>`.
- Authentification : GitHub CLI, connexion par navigateur (aucun token dans le chat
  ni dans le dépôt).

## 10. Internationalisation (étape 2)

Décidé avec Corentin, en complément de la section 5 :

- **L'anglais est la langue de base.** Le HTML porte le texte anglais balisé
  (`data-i18n`), remplacé dès le chargement. Le français devient une traduction
  ordinaire (`data/i18n/fr.json`), pas la langue de référence des fichiers.
- **Ordre de choix** : `?lang=` dans l'URL → choix mémorisé → langue du navigateur
  si gérée → anglais. L'URL est partageable (lien vers une version précise).
- **Si un fichier de traduction ne se charge pas** : la page reste en anglais, sans
  erreur visible ; un avertissement console suffit au développeur.
- **`<noscript>` en anglais** : il ne peut pas être traduit sans JavaScript.
- **Pas de clignotement** : `lang-boot.js` (script classique bloquant, comme
  `theme-boot.js`) choisit la langue avant le premier rendu et masque la page
  (`html[data-i18n-pending]`) uniquement pour les visiteurs non anglophones, avec
  un minuteur de sécurité de 2,5 s qui la révèle si la traduction n'arrive jamais.
  Aucun script en ligne : la CSP `script-src 'self'` reste valide.
- **Écart assumé** avec la règle « aucun texte en dur » du brief : le HTML contient
  l'anglais de secours. Sans cela, la page serait vide sans JavaScript, sans titre
  ni description pour les moteurs de recherche. Tout le reste vient des JSON.

## 11. Moteur du questionnaire (étape 3)

- **Données entièrement séparées** : `data/questionnaire.json` décrit les étapes,
  sections et champs ; le moteur (`assets/js/questionnaire.js`) ne contient aucun
  libellé. Ajouter une question ne demande pas de toucher au code.
- **Routes en `#`** : `#/`, `#/questionnaire` (reprise), `#/step/<id>`. Aucune
  configuration serveur, le bouton « Précédent » du navigateur fonctionne.
- **Progression** : `localStorage`, clé `briefmypc.answers`, versionnée, purgée
  après 30 jours sans activité, effaçable.
- **« Je ne sais pas »** : réponse de premier ordre (champ désactivé, étape
  validable), sauf sur le nom et les coordonnées.
- **Validation** : par champ (obligatoire, format e-mail, téléphone, plage
  numérique, longueur) et par section (`requireOneOf` : e-mail ou téléphone).
  Messages traduits, focus sur le premier champ en erreur, annonce `aria-live`.
- **Rendu** : DOM construit avec `createElement`/`textContent`, jamais
  `innerHTML` ; la CSP n'autorise ni inline ni style en ligne.
- **Aides** : `<details>` (clavier, tactile, lecteur d'écran), liens externes en
  `rel="noopener noreferrer"`.
- **Contenu provisoire** : trois étapes `demo-*` couvrant tous les types de
  champs (texte, e-mail, téléphone, radio, cases, sélection, curseur, groupes
  répétables). Elles sont remplacées par les étapes A à H à l'étape 4.
- **À prévoir à l'étape 4** : affichage conditionnel des questions de détail selon
  l'usage choisi (`showIf`), puis préconfigs et fourchettes de budget.

- **Contenu** : les étapes A à G du brief sont en place (coordonnées, usages,
  préconfiguration, personnalisation, périphériques, budget, remarques). L'étape H
  (récapitulatif et exports) arrive à l'étape 5.
- **Affichage conditionnel** (`showIf`) : les questions de détail n'apparaissent
  que pour les usages concernés (jeux, création, streaming, autre). Clauses `in`,
  `equals`, `not`, `containsAny` ; un champ masqué est ignoré par la validation.
- **Préconfigs** : `data/presets.json`, six profils, fourchettes provisoires du
  brief, `updatedAt` affiché et avertissement permanent. Choisir une préconfig
  remplit l'étape de personnalisation **sans écraser** une réponse déjà donnée.
- **Types de champs ajoutés** : `boolean` (case unique, ex. « aucun périphérique »),
  `preset` (cartes de choix), `notice` (bloc d'information non répondable).

## 12. Récapitulatif et exports (étape 5)

- **Route `#/summary`**, atteinte via « Terminer » à la dernière étape. Une section
  par étape, un lien « Modifier » par section, valeurs traduites et formatées.
- **PDF** : `window.print()` + `assets/css/print.css` (jamais chargée à l'écran).
  Le titre du document est remplacé le temps de l'impression par
  `briefmypc-sheet-AAAA-MM-JJ`, donc aucun nom de client dans le fichier exporté.
- **E-mail** : `mailto:` vide, sujet et corps encodés, sans adresse de monteur en
  dur. Limite expliquée à l'utilisateur : le PDF doit être téléchargé puis joint.
- **Copie** : API presse-papiers avec repli `execCommand`.
- **Effacement** : bouton dans la fiche et dans le pied de page, confirmation
  native, purge du `localStorage`, retour à l'accueil.
- **Mentions** : date de création et « Document de besoins, non contractuel ».
- Les textes juridiques définitifs et les `TODO(Corentin)` restent pour l'étape 6.

## 13. Pages légales et confidentialité (étape 6)

- Deux pages statiques (`privacy.html`, `legal.html`) plutôt que des routes en
  `#`, pour qu'elles soient partageables, indexables et lisibles sans JavaScript.
- Contenu factuel uniquement : ce qui est stocké, où, combien de temps, ce qui
  n'est pas fait, comment effacer. Aucun texte juridique rédigé d'office.
- **Identité validée par Corentin** : éditeur `Corentin VERNET`, contact
  `corentin.informatique89@gmail.com`, aucune adresse postale publiée.
- **Hébergeur** : Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107,
  États-Unis.
- **TODO restants** (visibles sur les pages) : directeur de la publication, durée
  de conservation des journaux de l'hébergeur, relecture des droits et de la page
  avant mise en ligne.
- Le bouton « Effacer toutes mes données » est présent dans le pied de page de
  toutes les pages, y compris les pages légales.

## 14. Autres langues (étape 8)

- Six langues complètes : anglais (base), français, espagnol, allemand, italien,
  portugais. Chacune fait 287 clés, vérifiées automatiquement par
  `node tools/check-i18n.mjs` (aucune clé manquante, aucune clé en trop).
- Les quatre nouvelles traductions ont été rédigées pour le projet, pas
  soutenues par un service externe. **Une relecture par un locuteur natif est
  recommandée** avant publication, en particulier pour l'allemand (composés) et
  le portugais (variante brésilienne assumée, à confirmer).
- Ajouter une langue reste une opération de données : un fichier JSON, deux
  listes de codes (`i18n.js` et `lang-boot.js`), puis le vérificateur.

## 15. Ce qui reste ouvert

- Liens professionnels des aides : `TODO(Corentin)` en attendant ses sources.
- Mentions légales : emplacements `TODO(Corentin)`, aucun texte juridique inventé.
- Fourchettes de budget : valeurs provisoires du brief, à faire valider par un monteur.
- Nom de domaine : **`briefmypc.com` n'est pas encore enregistré**. Le site vit
  sur <https://briefmypc.corentin-informatique89.workers.dev/> ; le domaine sera
  peut-être acheté plus tard, auquel cas les URLs du site (canonique, Open Graph,
  sitemap, robots) devront être activées (voir `docs/deploiement.md`, section D).
## 16. Décisions prises après l'audit du code (phase 1)

- **D1 — Fourchettes provisoires** : un badge « Estimation provisoire » est affiché
  près de chaque fourchette ; la phrase « Fourchettes mises à jour le … » n'apparaît
  que si provisional vaut alse dans data/presets.json. Les valeurs elles-mêmes
  ne changent pas tant qu'une boutique ne les a pas validées.
- **D2 — Conservation** (décision de Corentin, inverse de la recommandation de
  l'audit) : les **coordonnées** restent en localStorage pendant 30 jours, pour
  qu'un client retrouve sa fiche et saute l'étape contact lors d'une visite
  suivante. **Toutes les autres réponses** passent en sessionStorage et sont
  donc effacées à la fermeture de l'onglet. Thème et langue restent en
  localStorage sans date d'expiration.
- **D3 — Option « Je ne sais pas »** : conservée sur les **choix techniques**
  (matériel, refroidissement, boîtier, connectique, système, licence, installation,
  résolution et fréquence d'écran), sur l'**usage principal**, le **budget** et la
  **souplesse**. Retirée sur toutes les **coordonnées**, les **textes libres**
  facultatifs, la **préconfig** (l'option « Partir de zéro » suffit), la **liste de
  périphériques**, les **écrans** et les **remarques**.
  Les anciens enregistrements contenant unknown: true sur un champ désormais sans
  option sont ignorés (validation, récapitulatif, fiche).
## 17. Décisions prises après l'audit du code (D4-D7)

- **D4 — Partage et PDF** : décision de Corentin de revenir sur le choix de l'étape 0.
  Le PDF est désormais **fabriqué dans le navigateur** avec **pdf-lib** (licence MIT,
  auto-hébergée dans le dépôt, aucune requête tierce). Le bouton « Partager » utilise
  
avigator.share() avec le fichier PDF là où l'API est disponible (téléphones),
  avec repli sur le téléchargement. L'impression papier reste disponible.
  La génération interne ne déclenche **aucune** requête réseau et n'utilise ni
  eval ni Function.
- **D5 — Confirmation** : boîte <dialog> native dans la page (stylée comme le
  site, focus géré, Échap native) au lieu de window.confirm().
- **D6 — Dépendance de test** : jsdom en devDependencies pour
  	ools/check-navigation.mjs. Développement uniquement, jamais déployé ; le site
  lui-même reste sans dépendance à l'exécution (hors pdf-lib, choix D4).
- **D7 — Déploiement** : le site tourne sur **Cloudflare Workers** à l'adresse
  https://briefmypc.corentin-informatique89.workers.dev/, et **tout le dépôt est
  actuellement public** (/README.md, /docs/cadrage.md, /docs/securite.md,
  /tools/check-security.mjs, /LICENSE répondent 200). Décision : ajouter un
  wrangler.jsonc et un .assetsignore excluant docs/, 	ools/, README.md,
  LICENSE, sans déplacer aucun fichier du site.