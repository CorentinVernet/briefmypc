/**
 * Minimal translation engine: no dependency, one JSON file per language.
 *
 * Rules:
 * - English (data/i18n/en.json) is the base language carried by the HTML itself.
 * - A visitor gets: explicit choice in the URL (?lang=), then stored choice,
 *   then the browser language if supported, then English.
 * - A missing key falls back to English, then to the key name itself.
 * - Nothing leaves the browser: translations are fetched from the same origin.
 */

const STORAGE_KEY = "briefmypc.lang";
const SUPPORTED_LANGUAGES = ["en", "fr", "es", "de", "it", "pt"];
const FALLBACK_LANGUAGE = "en";
const BASE_PATH = "/data/i18n";
const PENDING_ATTRIBUTE = "data-i18n-pending";

let activeLanguage = FALLBACK_LANGUAGE;
let activeMessages = {};
let fallbackMessages = {};
let missingKeys = 0;

/** @type {Map<string, Promise<object | null>>} */
const bundles = new Map();

function normalize(code) {
  return typeof code === "string" ? code.trim().toLowerCase().split("-")[0] : "";
}

export function getSupportedLanguages() {
  return SUPPORTED_LANGUAGES.slice();
}

export function getActiveLanguage() {
  return activeLanguage;
}

function readUrlLanguage() {
  try {
    const value = normalize(new URLSearchParams(window.location.search).get("lang"));
    return SUPPORTED_LANGUAGES.includes(value) ? value : "";
  } catch {
    return "";
  }
}

function readStoredLanguage() {
  try {
    const value = normalize(window.localStorage.getItem(STORAGE_KEY));
    return SUPPORTED_LANGUAGES.includes(value) ? value : "";
  } catch {
    return "";
  }
}

export function detectBrowserLanguage() {
  const candidates =
    Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language];

  for (const candidate of candidates) {
    const value = normalize(candidate);
    if (SUPPORTED_LANGUAGES.includes(value)) {
      return value;
    }
  }
  return "";
}

export function resolveLanguage() {
  return readUrlLanguage() || readStoredLanguage() || detectBrowserLanguage() || FALLBACK_LANGUAGE;
}

/**
 * Loads one language file and caches the promise.
 * @param {string} language
 * @returns {Promise<object | null>} null when the file is missing or unreadable.
 */
function loadBundle(language) {
  if (bundles.has(language)) {
    return bundles.get(language);
  }

  // No `cache` option on purpose: Cloudflare serves the JSON with
  // `cache-control: public, max-age=0, must-revalidate` and an ETag, so the
  // browser already revalidates on every load (a 304 when nothing changed).
  // Forcing "no-cache" would change nothing.
  const request = fetch(`${BASE_PATH}/${language}.json`)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response.json();
    })
    .catch((error) => {
      console.warn(`[i18n] Could not load "${language}" translations; English stays active.`, error);
      return null;
    });

  bundles.set(language, request);
  return request;
}

/** Reads a dotted key such as "hero.title". */
function lookup(messages, key) {
  return key
    .split(".")
    .reduce((value, part) => (value && typeof value === "object" ? value[part] : undefined), messages);
}

function interpolate(text, variables) {
  return text.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(variables, name) ? String(variables[name]) : match
  );
}

/**
 * Returns a raw value (object, array…) for keys that are not plain text,
 * such as option lists. No plural handling, no interpolation.
 * @param {string} key
 */
export function tRaw(key) {
  const value = lookup(activeMessages, key);
  if (value !== undefined) {
    return value;
  }
  return lookup(fallbackMessages, key);
}

/**
 * Translates a key.
 * Supports plural objects ({ "one": "…", "other": "…" }) through `count`.
 * @param {string} key
 * @param {Record<string, string | number>} [variables]
 * @returns {string}
 */
export function t(key, variables = {}) {
  let value = lookup(activeMessages, key);

  if (value === undefined) {
    value = lookup(fallbackMessages, key);
    if (value === undefined) {
      missingKeys += 1;
      return key;
    }
  }

  if (value && typeof value === "object") {
    const form = new Intl.PluralRules(activeLanguage).select(Number(variables.count ?? 0));
    value = value[form] ?? value.other ?? key;
  }

  return interpolate(String(value), variables);
}

/**
 * Applies translations to the document (or a subtree).
 * Elements use `data-i18n="key"` for text and `data-i18n-attr="attr:key; …"`.
 * @param {ParentNode} [root]
 */
export function applyTranslations(root = document) {
  missingKeys = 0;

  root.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });

  root.querySelectorAll("[data-i18n-attr]").forEach((element) => {
    element.dataset.i18nAttr.split(";").forEach((pair) => {
      const [attribute, key] = pair.split(":").map((part) => part.trim());
      if (attribute && key) {
        element.setAttribute(attribute, t(key));
      }
    });
  });

  document.documentElement.lang = activeLanguage;
  document.documentElement.dataset.i18nMissing = String(missingKeys);
}

function revealContent() {
  document.documentElement.removeAttribute(PENDING_ATTRIBUTE);
}

/**
 * Loads the best available language and applies it.
 * Never throws: on any failure the English text already in the HTML stays.
 * @returns {Promise<string>} The language actually applied.
 */
export async function initI18n() {
  const requested = SUPPORTED_LANGUAGES.includes(window.__BRIEFMYPC_LANGUAGE__)
    ? window.__BRIEFMYPC_LANGUAGE__
    : resolveLanguage();

  const english = await loadBundle(FALLBACK_LANGUAGE);
  if (!english) {
    revealContent();
    return FALLBACK_LANGUAGE;
  }

  let bundle = requested === FALLBACK_LANGUAGE ? english : await loadBundle(requested);
  if (!bundle) {
    bundle = english;
  } else {
    activeLanguage = requested;
  }

  activeMessages = bundle;
  fallbackMessages = english;
  applyTranslations();
  revealContent();
  return activeLanguage;
}

/**
 * Switches language at runtime, stores the choice and reflects it in the URL.
 * @param {string} language
 * @returns {Promise<boolean>} false when the language file cannot be loaded.
 */
export async function setLanguage(language) {
  const target = SUPPORTED_LANGUAGES.includes(normalize(language))
    ? normalize(language)
    : FALLBACK_LANGUAGE;

  const bundle = await loadBundle(target);
  if (!bundle) {
    return false;
  }

  activeLanguage = target;
  activeMessages = bundle;

  try {
    window.localStorage.setItem(STORAGE_KEY, target);
  } catch {
    // Storage blocked: the language still applies for this visit.
  }

  applyTranslations();
  updateUrl(target);
  document.dispatchEvent(new CustomEvent("i18n:change", { detail: { language: target } }));
  return true;
}

function updateUrl(language) {
  try {
    const url = new URL(window.location.href);
    if (language === FALLBACK_LANGUAGE) {
      url.searchParams.delete("lang");
    } else {
      url.searchParams.set("lang", language);
    }
    window.history.replaceState({}, "", url);
  } catch {
    // Non-fatal: the URL simply keeps its previous value.
  }
}

/**
 * Language names for the selector, written in their own language.
 *
 * They come from the small `languages.json` file instead of the six translation
 * bundles: filling a selector must not download ~110 KB of translations.
 * tools/check-i18n.mjs keeps that list in sync with the bundles.
 * @returns {Promise<Array<{ code: string, name: string }>>}
 */
export async function loadLanguageNames() {
  const fallback = SUPPORTED_LANGUAGES.map((code) => ({ code, name: code.toUpperCase() }));

  try {
    const response = await fetch(`${BASE_PATH}/languages.json`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    const listed = Array.isArray(data?.languages) ? data.languages : [];

    return SUPPORTED_LANGUAGES.map((code) => {
      const entry = listed.find((candidate) => candidate?.code === code && typeof candidate.name === "string");
      return entry ?? fallback.find((candidate) => candidate.code === code);
    });
  } catch (error) {
    console.warn("[i18n] Could not load the language list; codes are used instead.", error);
    return fallback;
  }
}

/* Locale-aware formatting, shared by every page and export. */

export function formatNumber(value, options = {}) {
  return new Intl.NumberFormat(activeLanguage, options).format(value);
}

export function formatDate(value, options = { dateStyle: "long" }) {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat(activeLanguage, options).format(date);
}

export function formatCurrency(value, currency = "EUR", options = { maximumFractionDigits: 0 }) {
  return new Intl.NumberFormat(activeLanguage, { style: "currency", currency, ...options }).format(value);
}