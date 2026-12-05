# Déploiement sur Cloudflare Pages

Ce guide est volontairement détaillé : chaque action est à faire **par toi**, dans
ton compte. Je n'ai aucun accès à Cloudflare, à ton registrar ni à ton domaine.

Le dépôt est prêt : <https://github.com/CorentinVernet/briefmypc> (branche `main`,
site statique, **aucune étape de build**).

---

## A. Créer le projet Pages (5 minutes)

1. Va sur <https://dash.cloudflare.com> et connecte-toi (crée un compte gratuit si
   besoin).
2. Dans le menu de gauche : **Workers & Pages**, puis **Create**.
3. Onglet **Pages**, bouton **Connect to Git**.
4. Autorise Cloudflare à accéder à GitHub (une seule fois), puis choisis le dépôt
   **`CorentinVernet/briefmypc`** et la branche **`main`**.
5. **Begin setup**.

## B. Réglages de build — attention, tout doit rester vide

| Champ | Valeur | Pourquoi |
|---|---|---|
| Project name | `briefmypc` | donnera l'URL `briefmypc.pages.dev` |
| Framework preset | **None** | aucun framework |
| Build command | **(vide)** | le site est déjà prêt à être servi |
| Build output directory | **`/`** (une barre oblique) | les fichiers sont à la racine du dépôt |

Clique **Save and Deploy**. Le premier déploiement prend moins d'une minute.

> Si un champ « Build command » est obligatoire dans ton interface, mets `exit 0` :
> cela ne construit rien et ne casse rien.

## C. Vérifier avant de toucher au domaine

Cloudflare te donne une URL du type `https://briefmypc.pages.dev`.

1. Ouvre-la : l'accueil doit s'afficher, le questionnaire fonctionner.
2. F12 → onglet **Réseau** : aucune requête ne doit partir vers un autre domaine.
3. F12 → **Console** : aucune ligne « Refused to load… » (violation CSP).
4. Vérifie les en-têtes :

```powershell
curl.exe -I https://briefmypc.pages.dev/
```

Tu dois voir `content-security-policy`, `strict-transport-security`,
`x-content-type-options`, `referrer-policy`, `permissions-policy`.
**C'est le seul endroit où ces en-têtes sont réellement actifs** : en local,
`python -m http.server` ne les envoie pas.

## D. Relier briefmypc.com

### Cas 1 — le domaine est déjà chez Cloudflare (le plus simple)

1. Projet Pages → onglet **Custom domains** → **Set up a custom domain**.
2. Saisis `briefmypc.com`, valide : Cloudflare crée l'enregistrement DNS tout seul.
3. Répète avec `www.briefmypc.com` si tu veux aussi cette adresse.
4. Attends 1 à 5 minutes, puis teste `https://briefmypc.com`.

### Cas 2 — le domaine est chez un autre registrar

Deux options :

- **Changer les serveurs DNS** pour ceux de Cloudflare (recommandé, gratuit) :
  Cloudflare te donne deux adresses `xxx.ns.cloudflare.com` à recopier chez ton
  registrar. Propagation : de quelques minutes à 24 h.
- **Ou** garder le DNS chez le registrar et créer un enregistrement `CNAME`
  `www` → `briefmypc.pages.dev`, plus une redirection de l'apex vers `www`
  (les enregistrements `CNAME` sur un domaine nu ne sont pas toujours permis).

> **Important** : n'achète rien et ne change aucun DNS sans être sûr du nom exact
> (`briefmypc.com`). Une erreur de frappe t'enverrait sur un autre site.

## E. Réglages Cloudflare recommandés (SSL/TLS)

Dans le tableau de bord Cloudflare, zone `briefmypc.com` :

| Réglage | Valeur | Où |
|---|---|---|
| SSL/TLS mode | **Full (strict)** | SSL/TLS → Overview |
| Always Use HTTPS | **On** | SSL/TLS → Edge Certificates |
| Automatic HTTPS Rewrites | **On** | idem |
| HSTS | Facultatif : déjà envoyé par `_headers` | idem |
| Brotli | **On** | Speed → Optimization |

## F. Mises à jour du site

- **Chaque `git push` sur `main`** déclenche un déploiement automatique (~30 s).
- Une branche poussée donne une **URL de préversion** : pratique pour tester sans
  toucher à la production.
- Pour revenir en arrière : projet Pages → onglet **Deployments** → choisir un
  déploiement précédent → **Rollback**.
- Pas besoin de vider le cache : Cloudflare revalide les fichiers modifiés.

## G. Contrôles après mise en ligne

Reprends la liste de [`docs/securite.md`](securite.md) section 5 :

- [ ] en-têtes visibles sur `https://briefmypc.com`
- [ ] aucune requête vers un domaine tiers (onglet Réseau)
- [ ] console sans violation CSP
- [ ] parcours complet sur un vrai téléphone
- [ ] thème clair et sombre sur les 4 pages
- [ ] Lighthouse (F12 → Lighthouse) : viser ≥ 90 partout
- [ ] `TODO(Corentin)` des mentions légales complétés
- [ ] fourchettes de budget validées par un monteur

## H. En cas de problème

| Symptôme | Cause probable | Solution |
|---|---|---|
| Page blanche | fichiers non déployés à la racine | vérifier que `index.html` est bien à la racine du dépôt et que le dossier de sortie est `/` |
| 404 sur une étape | ancienne URL sans `#` | les étapes utilisent `#/step/…` : l'URL doit contenir le `#` |
| Styles absents | cache navigateur | Ctrl+F5 |
| « Not secure » sur le domaine | certificat pas encore émis | attendre quelques minutes, vérifier que le DNS pointe bien vers Cloudflare |
| En-têtes absents | `_headers` non déployé | vérifier `https://briefmypc.com/_headers` → doit répondre 404 ou être ignoré, mais le fichier doit exister à la racine du dépôt |
| Domaine ne répond pas | propagation DNS | attendre jusqu'à 24 h, tester `nslookup briefmypc.com` |

## I. Coût

Le plan gratuit de Cloudflare Pages suffit largement : déploiements illimités,
500 builds par mois, bande passante illimitée pour un site statique. Aucune
carte bancaire n'est nécessaire.