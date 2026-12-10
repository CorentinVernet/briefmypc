# Sécurité — état des lieux et liste de vérification

Ce document sert de preuve et de mode d'emploi. Il décrit ce qui est en place,
ce qui a été vérifié, comment le revérifier, et ce qui reste à contrôler au
moment de la mise en ligne.

## 1. Principe

Le site est **statique**, servi par **Cloudflare Workers** (fichiers statiques) : aucun serveur applicatif, aucune base de données,
aucun compte. La surface d'attaque se limite au navigateur du visiteur. Deux
règles en découlent :

1. **Rien ne sort du navigateur.** Les seules lectures réseau sont des fichiers
   du site lui-même (`assets/…`, `data/*.json`).
2. **Toute saisie est traitée comme hostile.** Aucune donnée utilisateur ne
   passe par du HTML interprété.

## 2. En-têtes envoyés (`_headers`)

| En-tête | Valeur | Rôle |
|---|---|---|
| `Content-Security-Policy` | `default-src 'self'` … | Seule l'origine du site est autorisée ; aucun script en ligne, aucun style en ligne, aucune requête tierce |
| `X-Content-Type-Options` | `nosniff` | Empêche l'interprétation d'un fichier dans un autre type |
| `Referrer-Policy` | `no-referrer` | Aucune URL de provenance transmise à un site externe |
| `X-Frame-Options` | `DENY` | Interdit l'affichage du site dans une iframe (clickjacking) |
| `frame-ancestors` (CSP) | `'none'` | Même protection, version moderne |
| `base-uri` (CSP) | `'none'` | Empêche le détournement des URL relatives |
| `form-action` (CSP) | `'self'` | Aucun formulaire ne peut poster ailleurs |
| `Permissions-Policy` | tout à `()` | Caméra, micro, géolocalisation, USB, etc. désactivés |
| `Cross-Origin-Opener-Policy` | `same-origin` | Isole l'onglet des fenêtres ouvertes par le site |
| `Cross-Origin-Resource-Policy` | `same-origin` | Empêche un autre site de charger nos ressources |
| `X-Permitted-Cross-Domain-Policies` | `none` | Pas de politique cross-domain (Flash/PDF) |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | Force HTTPS pendant un an |

**Écart documenté** : `connect-src 'self'` au lieu de `'none'`. Charger
`data/questionnaire.json` et `data/i18n/*.json` avec `fetch()` est une requête
de type `connect` ; avec `'none'`, le site ne démarre pas. `'self'` n'autorise
que les fichiers du site : aucun tiers n'est joignable. Décision validée à
l'étape 0 et rappelée dans `docs/cadrage.md`.

`Strict-Transport-Security` est aussi configurable dans le tableau de bord
Cloudflare ; si tu l'actives là-bas, l'en-tête de `_headers` est redondant mais
inoffensif. `preload` n'est volontairement pas activé (engagement difficile à
annuler).

## 3. Mesures dans le code

- Aucun `innerHTML`, `outerHTML`, `insertAdjacentHTML` ni `document.write` :
  tout le DOM est construit avec `createElement` et `textContent`.
- Aucun `eval`, aucune `new Function`, aucun gestionnaire `onclick="…"`.
- Le PDF est fabriqué dans le navigateur par **pdf-lib 1.17.1** (MIT), copiée dans
  `assets/vendor/` et **chargée seulement au premier export** ; `check-security.mjs`
  vérifie qu'elle ne contient ni `eval` ni `new Function`.
- Aucun script, style ou gestionnaire en ligne (la CSP les bloquerait de toute
  façon).
- Aucun cookie. Deux stockages seulement : `localStorage` pour le thème, la langue
  et les coordonnées (30 jours), `sessionStorage` pour le reste des réponses (effacé
  à la fermeture de l'onglet).
- Les liens externes portent `rel="noopener noreferrer"` et `target="_blank"`.
- Les données des réponses ne sont jamais injectées dans du HTML : ni dans la
  fiche, ni dans le presse-papiers, ni dans le lien `mailto:` (encodage
  `encodeURIComponent`).
- Aucune dépendance externe : ni CDN, ni police distante, ni bibliothèque.

## 4. Vérifications effectuées

| Vérification | Commande / moyen | Résultat |
|---|---|---|
| Motifs dangereux, inline, ressources externes, secrets | `node tools/check-security.mjs` | 0 problème sur 9 scripts, 4 pages, 8 feuilles de style |
| Clés de traduction (aucun texte manquant) | `node tools/check-i18n.mjs` | 6 langues, 0 clé manquante |
| CSP réelle appliquée aux réponses HTTP | serveur local qui rejoue `_headers` + sonde `securitypolicyviolation` | 0 violation sur l'accueil, le questionnaire, la fiche et les pages légales |
| Script en ligne volontaire (test négatif) | même banc, `script` inline injecté | bien bloqué par `script-src` (1 violation attendue) |
| Mise en page 360 px | rendu dans une iframe de 360 px | aucun débordement horizontal |
| Aucune requête tierce | code : aucune URL absolue hors lien `<a>` | conforme |

## 5. Ce qu'il reste à vérifier après le déploiement (étape 10)

1. **En-têtes réellement servis** : ouvrir l'URL Cloudflare, F12 → onglet
   « Réseau » → cliquer sur le document → « En-têtes de réponse ». Les valeurs
   du tableau doivent apparaître.
2. **Aucune requête externe** : dans ce même onglet, filtrer par domaine : tout
   doit venir de `briefmypc.corentin-informatique89.workers.dev` (ou, le jour où
   il sera acheté, de `briefmypc.com`), rien d'autre.
3. **CSP sans erreur** : console du navigateur, aucune ligne
   « Refused to load… ».
4. **Score Lighthouse** : mode navigation privée, onglet Lighthouse, catégories
   Performance / Accessibilité / Bonnes pratiques / SEO.
5. **Test mobile réel** : un vrai téléphone, pas seulement la fenêtre réduite.
6. **Relecture des pages légales** et complétion des `TODO(Corentin)`.

## 6. Limites connues (à expliquer à l'utilisateur, pas des failles)

- **`mailto:`** : le résumé part dans le logiciel de messagerie du visiteur, qui
  peut le conserver. Le PDF n'est jamais joint ; l'interface le dit.
- **`localStorage`** : toute personne ayant accès à l'appareil (ou au profil du
  navigateur) peut lire les réponses. D'où le bouton d'effacement et la purge à
  30 jours.
- **Impression / PDF** : dépend du dialogue d'impression du navigateur ; aucun
  serveur n'intervient.
- **Hébergeur** : Cloudflare voit les adresses IP des visiteurs pour délivrer le
  site ; c'est mentionné dans la page Confidentialité (avec un `TODO` sur la
  durée de conservation).
- **Pas de CSP en mode rapport** : ajouter `report-uri` exigerait un service
  externe, ce qui contredirait la règle « aucune requête tierce ».

## 7. Liste de vérification avant publication

- [ ] `node tools/check-security.mjs` et `node tools/check-i18n.mjs` au vert
- [ ] En-têtes visibles sur l'URL déployée
- [ ] Aucune requête vers un domaine tiers dans l'onglet Réseau
- [ ] Console sans erreur ni violation CSP
- [ ] Lighthouse : performance, accessibilité, bonnes pratiques, SEO
- [ ] Parcours complet testé sur téléphone (360 px) et sur ordinateur
- [ ] Thème clair et sombre relus sur les 4 pages
- [ ] Pages légales relues et `TODO(Corentin)` complétés
- [ ] Aucun secret dans le dépôt (`gh` le signale aussi côté GitHub)
- [ ] Fourchettes de budget validées par un monteur