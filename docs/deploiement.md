# Déploiement sur Cloudflare Workers

Le site est en ligne sur **Cloudflare Workers** (fichiers statiques), pas sur
Pages : <https://briefmypc.corentin-informatique89.workers.dev/>.

> **Le domaine `briefmypc.com` n'est pas encore enregistré.** Corentin ne le
> possède pas aujourd'hui ; il sera peut-être acheté plus tard. En attendant,
> l'adresse `*.workers.dev` ci-dessus est la seule qui fonctionne, et **toutes
> les mentions de `briefmypc.com` présentes dans les fichiers du site** (URL
> canonique, balises Open Graph, `sitemap.xml`, `robots.txt`) sont des
> emplacements à activer le jour de l'achat — voir la section D.

Le dépôt contient désormais deux fichiers de configuration :

| Fichier | Rôle |
|---|---|
| `wrangler.jsonc` | nom du Worker, dossier publié (la racine), gestion des URL (`auto-trailing-slash`) et de la page 404 (`404-page`) |
| `.assetsignore` | liste des fichiers **jamais publiés** : `docs/`, `tools/`, `README.md`, `LICENSE`, `package.json`, `node_modules/`, fichiers Git… |

## A. Ce qui est publié, ce qui ne l'est plus

| Publié | Exclu |
|---|---|
| les 4 pages HTML, `assets/`, `data/`, `robots.txt`, `sitemap.xml`, `_headers` | `docs/`, `tools/`, `README.md`, `LICENSE`, `package.json`, `package-lock.json`, `wrangler.jsonc`, `node_modules/`, `.git/` |

Avant cette configuration, **tout le dépôt était téléchargeable** (vérifié le
7 décembre 2026 : `/README.md`, `/docs/cadrage.md`, `/tools/check-security.mjs`
répondaient 200). Rien de confidentiel n'y figurait, mais ces notes internes
n'ont pas à être en ligne.

## B. Publier une mise à jour

```powershell
npx wrangler login      # une seule fois : ouvre le navigateur
npx wrangler deploy     # publie en respectant .assetsignore
```

- `npx wrangler deploy --dry-run` construit le paquet **sans publier** : utile
  pour vérifier avant d'envoyer.
- `npx wrangler rollback` revient à la version précédente.
- Si tu passes par le tableau de bord (Workers → ton Worker → éditeur), **les
  fichiers exclus doivent être retirés à la main** : l'interface ne lit pas
  `.assetsignore`.

> Je n'ai pas pu exécuter `wrangler deploy --dry-run` ici : `wrangler` n'est pas
> installé dans le dépôt (ce serait une dépendance de développement de plus).
> Dis-moi si tu veux que je l'ajoute pour valider la configuration avant ton
> prochain envoi.

## C. Vérifier juste après un déploiement

```powershell
curl.exe -I https://briefmypc.corentin-informatique89.workers.dev/
curl.exe -I https://briefmypc.corentin-informatique89.workers.dev/docs/cadrage.md
```

1. La première commande doit renvoyer `content-security-policy`,
   `strict-transport-security`, `x-content-type-options`, `referrer-policy` et
   `permissions-policy`.
2. La seconde doit maintenant renvoyer **404** (le fichier n'est plus publié).
3. Ouvre le site, F12 → onglet **Réseau** → clique sur le document → **En-têtes
   de réponse** : les mêmes en-têtes doivent apparaître. C'est le moyen le plus
   simple de vérifier que `_headers` est bien appliqué.
4. Console : aucune ligne « Refused to load… ».

## D. Relier briefmypc.com

**À faire seulement le jour où le domaine est acheté** : tant qu'il ne l'est pas,
rien de cette section ne s'applique et le site reste sur son adresse
`*.workers.dev`.

Le jour venu, remplace `https://briefmypc.corentin-informatique89.workers.dev`
par `https://briefmypc.com` dans **cinq fichiers** :

| Fichier | À changer |
|---|---|
| `index.html` | `rel="canonical"`, `og:url`, `og:image` |
| `privacy.html` | `rel="canonical"`, `og:url`, `og:image` |
| `legal.html` | `rel="canonical"`, `og:url`, `og:image` |
| `sitemap.xml` | les trois `<loc>` |
| `robots.txt` | la ligne `Sitemap:` |

Puis republie (`npx wrangler deploy`) et déclare le site dans Search Console avec
le nouveau sitemap.

### Cas 1 — le domaine est déjà chez Cloudflare

1. Tableau de bord → **Workers & Pages** → ton Worker → **Settings** →
   **Domains & Routes** → **Add** → **Custom domain**.
2. Saisis `briefmypc.com`, valide : Cloudflare crée l'enregistrement DNS.
3. Répète pour `www.briefmypc.com` si tu veux cette adresse aussi.

### Cas 2 — le domaine est chez un autre registrar

- **Changer les serveurs DNS** pour ceux de Cloudflare (gratuit) : propagation de
  quelques minutes à 24 h ; ou
- créer un `CNAME` `www` → `briefmypc.corentin-informatique89.workers.dev`, plus
  une redirection de l'apex vers `www` (un `CNAME` sur un domaine nu n'est pas
  toujours accepté).

> Vérifie l'orthographe exacte (`briefmypc.com`) avant de toucher au DNS.

## E. Réglages Cloudflare recommandés (SSL/TLS)

| Réglage | Valeur | Où |
|---|---|---|
| SSL/TLS mode | **Full (strict)** | SSL/TLS → Overview |
| Always Use HTTPS | **On** | SSL/TLS → Edge Certificates |
| Automatic HTTPS Rewrites | **On** | idem |
| HSTS | déjà envoyé par `_headers` | — |
| Brotli | **On** | Speed → Optimization |

## F. Contrôles après mise en ligne

Reprends la liste de [`docs/securite.md`](securite.md) section 5 :

- [ ] en-têtes visibles sur `https://briefmypc.com`
- [ ] `/docs/…` et `/tools/…` renvoient 404
- [ ] aucune requête vers un domaine tiers (onglet Réseau)
- [ ] console sans violation CSP
- [ ] parcours complet sur un vrai téléphone
- [ ] thème clair et sombre sur les 4 pages
- [ ] Lighthouse (F12 → Lighthouse) : viser ≥ 90 partout
- [ ] `TODO(Corentin)` des mentions légales complétés
- [ ] fourchettes de budget validées par un monteur
- [ ] adresse `workers.dev` désactivée ou redirigée une fois le domaine actif

## G. En cas de problème

| Symptôme | Cause probable | Solution |
|---|---|---|
| Page blanche | `wrangler.jsonc` absent ou mauvais dossier | vérifier que `index.html` est à la racine et `assets.directory` à `./` |
| Anciennes notes encore accessibles | déploiement fait depuis le tableau de bord | repasser par `npx wrangler deploy`, qui lit `.assetsignore` |
| 404 sur une étape | URL sans `#` | les étapes utilisent `#/step/…` |
| Styles absents | cache navigateur | Ctrl+F5 |
| En-têtes absents | `_headers` non publié | vérifier qu'il n'est pas listé dans `.assetsignore` |
| Domaine ne répond pas | propagation DNS | attendre jusqu'à 24 h, tester `nslookup briefmypc.com` |

## H. Coût

Le plan gratuit de Cloudflare couvre largement ce site statique : 100 000
requêtes par jour sur Workers, assets statiques gratuits, aucune carte bancaire
nécessaire.
