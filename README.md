# BriefMyPC

A free static website that helps someone describe what they need from a computer
and produces a **clear sheet to hand to a PC builder or a shop**. The site sells
nothing, never recommends a specific component and sends no data: everything
happens in the browser.

- **Live site:** <https://briefmypc.corentin-informatique89.workers.dev/>
- **Domain `briefmypc.com`: not registered yet.** It may be bought later. Until
  then the `workers.dev` address above is the only one that works, and every
  `briefmypc.com` URL found in the site files (canonical link, Open Graph tags,
  `sitemap.xml`, `robots.txt`) is a placeholder to activate on that day — see
  [docs/deploiement.md](docs/deploiement.md), section D.
- **Licence:** MIT.
- No backend, no database, no account.

## Stack

| Item | Choice |
|---|---|
| HTML / CSS / JS | Vanilla, ES modules, **no build step** |
| Dependencies | pdf-lib 1.17.1 (MIT, self-hosted, loaded only when a PDF is requested); nothing else |
| Data | Static JSON files in `data/` |
| Translations | Home-made i18n, one JSON file per language |
| PDF | Built in the browser with pdf-lib; print stylesheet for paper |
| Storage | `localStorage` for contact details, theme and language; `sessionStorage` for the other answers |
| Hosting | Cloudflare Workers (static assets) |

## Structure

```
.
├─ index.html              landing + questionnaire + summary (hash routes)
├─ privacy.html            privacy page
├─ legal.html              legal notice (with TODO placeholders)
├─ 404.html                error page
├─ _headers                CSP and security headers (Cloudflare Workers)
├─ robots.txt              indexing rules
├─ sitemap.xml             three indexable pages
├─ wrangler.jsonc          deployment config (published directory, 404 page)
├─ .assetsignore           files never published (docs, tools, README, LICENSE)
├─ package.json            development scripts only (npm run check, npm test)
├─ assets/
│  ├─ css/                 tokens, base, layout, components, form, summary, pages, print
│  ├─ js/                  theme, i18n, router, store, questionnaire engine, fields, pdf
│  ├─ icons/               self-hosted SVG icons
│  ├─ img/                 og.png, the self-hosted share image
│  └─ vendor/              pdf-lib.min.js and its MIT licence
├─ data/
│  ├─ questionnaire.json   steps, sections, fields (data = content)
│  ├─ presets.json         preset profiles and budget ranges
│  └─ i18n/                en.json (base), fr/es/de/it/pt.json, languages.json
├─ docs/                   scope, security, tests, deployment (written in French)
├─ tools/                  local check scripts (never deployed)
└─ README.md
```

## Local test

ES modules and `fetch()` do not work over `file://`, so a small HTTP server is
needed. Two options, nothing heavy to install:

```powershell
# Option A — Python (usually already available)
python -m http.server 8000

# Option B — Node.js
npx --yes serve@latest -l 8000 .
```

Then open <http://localhost:8000>.

> If port 8000 is already taken, use another one (`8090` for instance). The local
> server is for development only: there is **no** request to a third party, which
> you can check in the browser's Network tab.

## Checks

```powershell
npm install      # once: jsdom, a development dependency used by the navigation test
npm run check    # translations, security, accessibility
npm test         # navigation, in a simulated browser
```

| Script | What it verifies |
|---|---|
| `node tools/check-i18n.mjs` | every language has the same keys as English, no missing key, no unknown key, and the three language-code lists agree with `data/i18n/languages.json` |
| `node tools/check-security.mjs` | no injection sink (`innerHTML`, `document.write`…), no `eval`, no inline script/style/handler, no external resource, no secret |
| `node tools/check-a11y.mjs` | WCAG contrast ratios of the colour pairs, one `h1` per page, `lang`, `title`, unique ids, `alt` attributes |
| `node tools/check-navigation.mjs` | exactly one view visible per route, the visible step follows a language change, and the contact step rules (email/phone) |

None of them is deployed, and the site itself has no runtime dependency besides
the vendored pdf-lib.

## Conventions

- Code, comments, variable and file names, JSON keys: **English**.
- Displayed text is never hard-coded in JS: it always comes from the translation
  files. One deliberate exception: the HTML carries the **English base text**.
- CSS: variables live in `tokens.css`; no inline style (the CSP forbids it).
- JS: ES modules, `textContent` for any user data, never `innerHTML`.
- Commits: English, [Conventional Commits](https://www.conventionalcommits.org/)
  (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `chore:`), one intent per commit.
- Main branch: `main`. No force push, never a secret in the repository.

## Internationalisation

**English is the base language**: the HTML carries the English text marked with
`data-i18n`, replaced as soon as the page loads with the visitor's language.
French is a translation like any other (`data/i18n/fr.json`).

Language is chosen in this order:

1. `?lang=xx` in the URL (shareable link);
2. the choice remembered in the browser;
3. the browser language when it is supported;
4. English.

Available languages: **en** (base), **fr**, **es**, **de**, **it**, **pt**. The
Spanish, German, Italian and Portuguese translations were written for this
project: a native speaker review is recommended before publication (Portuguese
follows Brazilian usage, to be confirmed).

Guaranteed behaviour:

- if a translation file is missing or fails to load, the page stays in English
  with no visible error (a console warning only);
- the `lang` attribute of `<html>` follows the applied language;
- `<noscript>` is English: it cannot be translated without JavaScript;
- numbers, dates and amounts go through `Intl` (`formatNumber`, `formatDate`,
  `formatCurrency` in `assets/js/i18n.js`).

**No flash of English.** Two classic scripts loaded in `<head>`
(`theme-boot.js`, `lang-boot.js`) run before the first paint: they apply the
theme and pick the language. When the visitor needs another language,
`lang-boot.js` hides the page (`html[data-i18n-pending]`) while the translation
loads, then `i18n.js` reveals it. A 2.5 s safety timer reveals it anyway if the
module never runs, so the page is never blank. No inline script: the CSP stays
intact.

Adding a language:

1. create `data/i18n/xx.json` by copying the keys of `en.json` (including
   `meta.selfName`);
2. add `"xx"` to `SUPPORTED_LANGUAGES`, in both `assets/js/i18n.js` and
   `assets/js/lang-boot.js` (the two lists must stay identical);
3. add `{ "code": "xx", "name": "…" }` to `data/i18n/languages.json`: this small
   file fills the language selector, so the six translations are not downloaded
   on every page;
4. run `node tools/check-i18n.mjs`: it checks the keys, the language list and the
   agreement between the three code lists.

## Questionnaire engine

All the content lives in `data/questionnaire.json`: the engine knows no label. A
step holds sections, a section holds fields.

```json
{
  "id": "contact",
  "titleKey": "steps.contact.title",
  "persistent": true,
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

Available field types: `text`, `email`, `tel`, `number`, `textarea`, `radio`,
`checkbox-group`, `select`, `slider`, `repeat`, plus `preset` (the profile cards)
and `boolean` (a single checkbox) and `notice` (an information block).

General rules:

- `required: true` makes the field mandatory; `unknownAllowed: false` removes the
  "I don't know" option (kept for the technical choices only);
- `helpKey` adds a disclosure help panel that works with the keyboard
  (`<details>`), instead of a tooltip that disappears on touch; `helpLink` opens
  an external source with `rel="noopener noreferrer"`;
- `requireOneOf` demands at least one filled field among a list (email or phone);
- `requireTogether` ties a choice to a detail (choosing "email" as the preferred
  contact method requires an email address);
- `maxLength`, `min`/`max` and the email/phone formats are checked in the
  browser, with translated messages.

Behaviour:

- **Routes:** `#/` home, `#/questionnaire` resumes where the visitor stopped,
  `#/step/<id>` opens one step, `#/summary` shows the sheet. The browser Back
  button works.
- **Progress:** contact details in `localStorage` for up to 30 days; every other
  answer in `sessionStorage`, therefore erased when the tab closes.
- **"I don't know"** is a real answer: the field is disabled and the step can be
  validated.
- **Validation:** errors appear under the field, `aria-invalid` is set on the
  control, focus moves to the first invalid field and an `aria-live` message
  announces the problem.
- **Nothing is sent:** `fetch` only reads `data/*.json`, on the same origin.

The content covers steps A to G of the project brief: contact details, usage,
preset, customisation, peripherals, budget and free remarks. Step H is the
summary and the exports. All copy and help texts live in the six translation
files.

Two extra mechanisms:

- **Conditional display:** a field can carry
  `"showIf": { "any": [{ "field": "primary", "in": ["gaming"] }] }`. Supported
  clauses: `in`, `equals`, `not`, `containsAny`. A hidden field is neither
  validated nor exported, and a stale error is cleared.
- **Presets:** the `preset` field shows the profiles from `data/presets.json`
  (`nameKey`, `summaryKey`, range, `values`). Choosing one fills the answers of
  the step named by `applyToStep`, **only where the visitor has not answered
  yet**: a deliberate choice is never overwritten.

## Presets and budget ranges

`data/presets.json` holds six profiles (office, gaming 1080p, gaming 1440p,
creation, programming, streaming) with an indicative range and levels of need.
The file carries `updatedAt` and a permanent warning: *"Indicative range:
hardware prices vary. Your builder will give you a precise quote."*

The values are **provisional** (the ones from the brief) and must be validated by
a PC builder before publication. While `"provisional": true`, each range shows a
"Provisional estimate" badge and the "last updated" date is hidden; setting the
flag to `false` swaps the two. The values only ever change in this file, never in
the code or the translations.

## Summary and exports (step H)

The `#/summary` route shows the sheet: one section per step, every value
translated and formatted (options, preset, amounts, screens), with an "Edit" link
that goes straight back to the matching step.

| Action | How it works |
|---|---|
| **Download the PDF** | built in the browser with **pdf-lib** (self-hosted, loaded on first use): A4, real text, correct accents, file name `briefmypc-sheet-YYYY-MM-DD.pdf` with no personal data. Long words (URLs) are split across lines, a row taller than a page continues on the next page, every character the standard font can encode is kept (œ, Œ, €, ×, dashes…), and an emoji can never break the export. |
| **Share** | `navigator.share()` with the **PDF file** where the browser supports it (phones); otherwise the button stays hidden and the download takes over. |
| **Print** | dedicated print stylesheet (`print.css`): A4, black on white, no background or image, for paper. |
| **Email** | `mailto:` link with no recipient. When the sheet is longer than ~1 800 encoded characters, the full text goes to the clipboard and the message stays short, asking to attach the downloaded PDF. |
| **Copy the text** | `navigator.clipboard.writeText`, with a fallback to `execCommand("copy")` when the API is unavailable. |
| **Delete my data** | button in the sheet **and** in the footer, with an in-page confirmation dialog (`<dialog>`), then both storages are cleared and the visitor returns home. |

The sheet carries the creation date and the mention "Document of requirements,
not a contract". No HTML is ever built from user input: everything goes through
`textContent`, including in the summary.

## Privacy and legal pages

Two static pages, reachable from the footer of every page:

- **`privacy.html`** — what is stored (answers, theme, language), where (the
  browser), for how long (contact details 30 days, the rest until the tab
  closes), what is *not* done (cookies, analytics, advertising, account,
  third-party request), what happens to the exported sheet, hosting logs, how to
  erase everything, rights, contact.
- **`legal.html`** — publisher, contact, publication director, hosting provider
  (Cloudflare, Inc.), intellectual property (MIT), personal data, cookies.

**Still to be completed by Corentin before publication** (shown as amber dashed
blocks on the pages, marked `TODO(Corentin)`):

| Where | What is needed |
|---|---|
| `legal.html` — publication director | name to display |
| `privacy.html` — hosting logs | retention period to confirm |
| `privacy.html` — rights | wording to review |
| `legal.html` — bottom of the page | general review before going live |

No legal text was written on his behalf: the structure is there, the wording
still has to be validated by Corentin (or by a professional).

## Security

The full review, the test results and the pre-publication checklist are in
[docs/securite.md](docs/securite.md) (French).

- Strict CSP in `_headers`: `default-src 'self'`, no `unsafe-inline`, no `unsafe-eval`.
- `connect-src 'self'`: only reading `data/*.json` on the same origin is allowed;
  no third party is reachable (documented deviation, see `docs/cadrage.md`).
- `frame-ancestors 'none'`, `base-uri 'none'`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, restrictive `Permissions-Policy`, COOP/CORP,
  `X-Permitted-Cross-Domain-Policies: none`.
- `Strict-Transport-Security: max-age=31536000; includeSubDomains` (Cloudflare can
  also manage it from its dashboard).
- Automated check: `node tools/check-security.mjs`.

## SEO

- `robots.txt` allows everything and points to the sitemap.
- `sitemap.xml` lists the three indexable pages (`/`, `privacy.html`,
  `legal.html`). The questionnaire and the sheet use `#` routes: they are not
  separate pages for a search engine, which is deliberate.
- Every page carries a canonical URL, **Open Graph** tags (title, description,
  1200 × 630 image) and a Twitter card.
- The share image `assets/img/og.png` is **self-hosted**: no external service, in
  line with the "no third-party request" rule.
- No JSON-LD structured data: it would need an inline `<script>`, which the CSP
  blocks.
- **All of those URLs point to `briefmypc.com`, which is not registered yet.**
  Until the domain is bought, they should be pointed at the live `workers.dev`
  address (or removed): a canonical or Open Graph URL pointing to a domain we do
  not own gives away the content's identity to whoever owns it.

## Deployment

The site is served by **Cloudflare Workers** (static assets):
<https://briefmypc.corentin-informatique89.workers.dev/>.

The step-by-step guide (publishing with `wrangler`, custom domain, HTTPS, header
verification, rollback) is in [docs/deploiement.md](docs/deploiement.md) (French).
`wrangler.jsonc` declares the published directory and the 404 page, while
`.assetsignore` keeps `docs/`, `tools/`, `README.md` and `LICENSE` out of what is
online.

The site is a plain static folder: no build, no output directory to configure
beyond the repository root.

## Roadmap

- [x] Step 0 — Scope and decisions (see `docs/cadrage.md`)
- [x] Step 1 — Project skeleton
- [x] Step 2 — Internationalisation (English base + French)
- [x] Step 3 — Questionnaire engine
- [x] Step 4 — Questionnaire content (steps A to G, help, presets)
- [x] Step 5 — Summary and exports (PDF, print, email, copy, erase)
- [x] Step 6 — Privacy and legal pages (TODO left to complete)
- [x] Step 7 — Security (final CSP, code review, checklist)
- [x] Step 8 — Other languages (es, de, it, pt)
- [x] Step 9 — Tests and polishing (see `docs/tests.md`)
- [ ] Step 10 — Deployment (guide ready, going live is up to Corentin)

## Development note

Adding a language needs no HTML change: one more JSON file, two code lists, one
entry in `data/i18n/languages.json`, then `node tools/check-i18n.mjs`. The whole
questionnaire — questions, options, help texts, presets — is edited in `data/`
without touching the engine.
