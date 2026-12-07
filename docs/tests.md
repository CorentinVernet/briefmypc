# Tests et finitions — résultats

Ce document rassemble ce qui a été vérifié automatiquement, ce qui doit l'être à
la main, et les problèmes corrigés à cette étape.

## 1. Contrôles automatisés (rejouables)

| Commande | Ce qu'elle vérifie | Résultat |
|---|---|---|
| `node tools/check-a11y.mjs` | contrastes WCAG des 16 paires de couleurs, un seul `h1` par page, `lang`, `title`, identifiants uniques, `alt` des images | **16/16 paires ≥ 4,5:1** (minimum mesuré : 4,8:1), 4 pages conformes |
| `node tools/check-i18n.mjs` | parité des 6 langues, clés utilisées par le HTML et les fichiers de données | 287 clés par langue, 0 manquante |
| `node tools/check-security.mjs` | motifs d'injection, scripts/styles en ligne, ressources externes, secrets | 0 problème |

## 2. Vérifications de rendu (Chrome sans interface)

| Test | Résultat |
|---|---|
| Largeur 320 px (accueil, étape de personnalisation, fiche, confidentialité, mentions) | aucun débordement horizontal |
| Largeurs 360 / 768 / 1280 px | aucun débordement |
| Thème clair et sombre | palette appliquée, contrastes conformes |
| Impression réelle (`--print-to-pdf`) d'une fiche remplie | PDF généré, **1 page A4**, 39 Ko |
| Noms accessibles des éléments interactifs (accueil, étape, fiche) | **0 élément sans nom** |
| Ordre des titres | pas de saut de niveau |
| Premier arrêt de tabulation | lien d'évitement |
| Barre de progression | porte un `aria-label` traduit |
| Région `aria-live` | présente sur chaque vue |

## 3. Problèmes trouvés et corrigés

1. **Changement de langue sans rechargement** : les vues construites par
   JavaScript (étapes du questionnaire, fiche récapitulative) restaient dans
   l'ancienne langue jusqu'au rechargement. Elles sont désormais re-rendues à la
   volée, sans perdre les réponses ni voler le focus.
2. **Débordement de 14 px à 320 px** : l'en-tête (marque + sélecteur + bascule de
   thème) dépassait. Il passe sur deux lignes sous 26 rem.
3. **Titres** : les vues (étape, fiche) n'avaient pas de `h1` visible ; le titre
   de vue est maintenant un `h1`, les sections des `h2`.

## 3.1 Test de navigation (jsdom)

```powershell
npm install          # une seule fois : jsdom est une dépendance de développement
node tools/check-navigation.mjs
```

Le script charge `index.html`, remplace `fetch` par la lecture des fichiers
locaux, démarre les vrais modules et vérifie :

- **une seule vue visible** après chaque navigation : accueil → questionnaire →
  fiche → retour au questionnaire → retour à l'accueil (le bug où la fiche restait
  affichée est couvert ici) ;
- un **changement de langue** retraduit l'étape réellement affichée ;
- l'étape contact **refuse** un nom seul, **refuse** un e-mail invalide même si un
  téléphone valide est présent, **accepte** un e-mail valide seul, **accepte** un
  téléphone valide seul ;
- e-mail et téléphone n'ont **pas** d'option « Je ne sais pas ».

`jsdom` (MIT) sert uniquement au développement : il n'est jamais déployé et
`node_modules/` est ignoré par Git.

## 4. Ce qui doit encore être testé à la main

Ces points demandent un vrai navigateur, un vrai appareil ou un outil externe.

- **Navigateurs** : Chrome, Firefox, Safari (macOS et iOS), Edge. Le code
  n'utilise que des API largement supportées (`fetch`, modules ES, `Intl`,
  `<details>`, `progress`), mais iOS Safari mérite un passage.
- **Téléphone réel** : 320 à 400 px, en portrait et en paysage ; zones tactiles
  de 44 px minimum.
- **Lecteur d'écran** : VoiceOver (iOS/macOS) ou NVDA (Windows) sur le parcours
  complet, en particulier les aides `<details>` et les messages d'erreur.
- **Lighthouse** (F12 → Lighthouse, mode navigation privée) sur l'accueil et sur
  une étape : viser ≥ 90 en performance, accessibilité et bonnes pratiques.
- **Impression papier** : vérifier l'aperçu avant impression, l'encre utilisée
  (noir sur blanc) et l'absence de coupure au milieu d'une section.
- **Copie du texte** et **`mailto:`** dans ton logiciel de messagerie réel.

## 5. Limites connues

- Le PDF dépend du dialogue d'impression du navigateur (choix de la décision à
  l'étape 0) : pas de bouton de téléchargement direct.
- Les traductions es/de/it/pt ont été rédigées pour le projet : relecture par un
  locuteur natif recommandée.
- Aucun test automatisé de bout en bout n'est embarqué dans le dépôt (pas de
  dépendance de test) : les scripts `tools/` sont volontairement autonomes.
## 3.2 Stockage séparé (decision D2)

Vérifié par un scénario à deux passes dans Chrome, avec le même profil :

| Passe | Résultat |
|---|---|
| 1 — remplir l'étape contact puis l'usage | localStorage["briefmypc.contact"] contient contact.identity.fullName et contact.identity.email ; sessionStorage["briefmypc.session"] contient usage.usage.primary |
| 2 — nouvel onglet, même profil | le nom est prérempli (« Corentin VERNET »), l'usage n'est pas restauré, la clé de session est absente |

Autrement dit : les coordonnées survivent à la fermeture de l'onglet (30 jours), le
reste non.
## 3.3 Export PDF (pdf-lib)

Le bouton « Télécharger le PDF » a été exercé dans Chrome sans interface, puis le
fichier produit a été **ouvert et relu avec pdf-lib** :

| Vérification | Résultat |
|---|---|
| Bibliothèque téléchargée avant le clic | non (chargement à la demande) |
| En-tête du fichier | `%PDF-` |
| Type du blob | `application/pdf` |
| Ouverture par pdf-lib | **1 page**, titre « Your requirements sheet », créateur « BriefMyPC » |
| Flux de contenu décompressé | **15 lignes de texte** dessinées, dont le titre, la date, la mention non contractuelle, « Corentin VERNET », le budget « 1 200 » et les trois lignes d'écran |
| Accents | conservés (é, è, ü, ç, ã) |
| Nom de fichier proposé | `briefmypc-sheet-2026-12-07.pdf` |
| Bouton « Partager » sans `navigator.share` | masqué |