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

## 10. Ce qui reste ouvert

- Liens professionnels des aides : `TODO(Corentin)` en attendant ses sources.
- Mentions légales : emplacements `TODO(Corentin)`, aucun texte juridique inventé.
- Fourchettes de budget : valeurs provisoires du brief, à faire valider par un monteur.
- Nom de domaine et hébergement : confirmés à l'étape 10.