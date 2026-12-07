#!/usr/bin/env node
/**
 * Development helper (never deployed): checks the translation files and the
 * links between data files and translations.
 *
 *   node tools/check-i18n.mjs
 *
 * - every language file must parse;
 * - every language must have exactly the same keys as the base language;
 * - every key used in the HTML (data-i18n / data-i18n-attr) must exist;
 * - every key referenced by data/*.json (labelKey, helpKey, optionsKey…) must exist.
 *
 * Exit code 1 on any problem, so it can be wired into a future CI check.
 */

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const BASE_LANGUAGE = "en";
const I18N_DIR = path.join(process.cwd(), "data", "i18n");
const LANGUAGE_LIST_FILE = "languages.json";
const DATA_DIR = path.join(process.cwd(), "data");
const JS_DIR = path.join(process.cwd(), "assets", "js");
const HTML_FILES = ["index.html", "404.html", "privacy.html", "legal.html"];
const KEY_PROPERTIES = [
  "labelKey",
  "helpKey",
  "optionsKey",
  "textKey",
  "nameKey",
  "summaryKey",
  "titleKey",
  "introKey",
  "unitKey"
];

function flatten(value, prefix = "", result = {}) {
  for (const [key, child] of Object.entries(value)) {
    const dotted = prefix ? `${prefix}.${key}` : key;
    const isPluralGroup =
      child && typeof child === "object" && !Array.isArray(child) && ("one" in child || "other" in child);

    if (child && typeof child === "object" && !Array.isArray(child) && !isPluralGroup) {
      flatten(child, dotted, result);
    } else {
      result[dotted] = child;
    }
  }
  return result;
}

const files = (await readdir(I18N_DIR)).filter((file) => file.endsWith(".json")).sort();
const languages = {};

for (const file of files) {
  if (file === LANGUAGE_LIST_FILE) {
    continue;
  }
  const code = file.replace(/\.json$/, "");
  try {
    languages[code] = flatten(JSON.parse(await readFile(path.join(I18N_DIR, file), "utf8")));
  } catch (error) {
    console.error(`✗ ${file}: invalid JSON (${error.message})`);
    process.exitCode = 1;
  }
}

let problems = 0;

/** Checks that the small selector list matches the bundles and the code. */
async function checkLanguageList() {
  const codes = files.map((file) => file.replace(/\.json$/, "")).filter((code) => code !== "languages").sort();

  let listed = null;
  try {
    listed = JSON.parse(await readFile(path.join(I18N_DIR, LANGUAGE_LIST_FILE), "utf8"));
  } catch (error) {
    problems += 1;
    console.error(`✗ data/i18n/languages.json: missing or invalid (${error.message})`);
    return;
  }

  const entries = Array.isArray(listed.languages) ? listed.languages : [];
  const listedCodes = entries.map((entry) => entry.code).sort();

  if (listedCodes.join() !== codes.join()) {
    problems += 1;
    console.error(
      `✗ languages.json lists [${listedCodes.join(", ")}] but the files are [${codes.join(", ")}]`
    );
  }

  for (const entry of entries) {
    const selfName = languages[entry.code]?.["meta.selfName"];
    if (selfName !== entry.name) {
      problems += 1;
      console.error(`✗ languages.json: "${entry.code}" is named "${entry.name}" but its file says "${selfName}"`);
    }
  }

  // The two code lists in the scripts must stay identical and match the files.
  for (const script of ["assets/js/i18n.js", "assets/js/lang-boot.js"]) {
    const source = await readFile(path.join(process.cwd(), script), "utf8");
    const match = source.match(/SUPPORTED_LANGUAGES = \[([^\]]+)\]/);
    const scriptCodes = match
      ? match[1]
          .split(",")
          .map((value) => value.trim().replace(/["']/g, ""))
          .filter(Boolean)
          .sort()
      : [];

    if (scriptCodes.join() !== codes.join()) {
      problems += 1;
      console.error(`✗ ${script}: SUPPORTED_LANGUAGES is [${scriptCodes.join(", ")}], files are [${codes.join(", ")}]`);
    }
  }

  if (problems === 0) {
    console.log(`✓ languages.json, both scripts and the ${codes.length} files agree`);
  }
}

await checkLanguageList();

const base = languages[BASE_LANGUAGE];
if (!base) {
  console.error(`✗ Missing base language file: data/i18n/${BASE_LANGUAGE}.json`);
  process.exit(1);
}

const baseKeys = new Set(Object.keys(base));
const pluralGroups = new Set();
for (const key of baseKeys) {
  const parts = key.split(".");
  parts.pop();
  pluralGroups.add(parts.join("."));
}


for (const [code, messages] of Object.entries(languages)) {
  if (code === BASE_LANGUAGE) {
    continue;
  }
  const keys = new Set(Object.keys(messages));
  const missing = [...baseKeys].filter((key) => !keys.has(key));
  const extra = [...keys].filter((key) => !baseKeys.has(key));

  if (missing.length > 0) {
    problems += missing.length;
    console.error(`✗ ${code}: ${missing.length} missing key(s): ${missing.slice(0, 10).join(", ")}`);
  }
  if (extra.length > 0) {
    problems += extra.length;
    console.error(`✗ ${code}: ${extra.length} unknown key(s): ${extra.slice(0, 10).join(", ")}`);
  }
  if (missing.length === 0 && extra.length === 0) {
    console.log(`✓ ${code}: ${keys.size} keys, in sync with ${BASE_LANGUAGE}`);
  }
}

/** Keys referenced from the HTML or the data files. */
const usedKeys = new Set();

for (const file of HTML_FILES) {
  let html;
  try {
    html = await readFile(path.join(process.cwd(), file), "utf8");
  } catch {
    continue;
  }
  for (const match of html.matchAll(/data-i18n="([^"]+)"/g)) {
    usedKeys.add(match[1]);
  }
  for (const match of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
    for (const pair of match[1].split(";")) {
      const key = pair.split(":")[1]?.trim();
      if (key) {
        usedKeys.add(key);
      }
    }
  }
}

/** Walks any JSON value and collects translation keys found in known properties. */
function collectKeys(value) {
  if (Array.isArray(value)) {
    value.forEach(collectKeys);
    return;
  }
  if (!value || typeof value !== "object") {
    return;
  }
  for (const [property, child] of Object.entries(value)) {
    if (KEY_PROPERTIES.includes(property) && typeof child === "string") {
      usedKeys.add(child);
    } else if (property === "optionsKey" && typeof child === "string") {
      usedKeys.add(child);
    } else {
      collectKeys(child);
    }
  }
}

const dataFiles = (await readdir(DATA_DIR)).filter((file) => file.endsWith(".json"));

for (const file of dataFiles) {
  try {
    collectKeys(JSON.parse(await readFile(path.join(DATA_DIR, file), "utf8")));
  } catch (error) {
    problems += 1;
    console.error(`✗ data/${file}: invalid JSON (${error.message})`);
  }
}

// Keys used from JavaScript: t("summary.title"), t('validation.email')…
const jsFiles = (await readdir(JS_DIR)).filter((entry) => entry.endsWith(".js"));
for (const file of jsFiles) {
  const script = await readFile(path.join(JS_DIR, file), "utf8");
  for (const match of script.matchAll(/\bt\(\s*["'`]([A-Za-z0-9_.]+)["'`]/g)) {
    usedKeys.add(match[1]);
  }
}

// A key written as an exact string literal is used too ("validation.email").
for (const file of jsFiles) {
  const script = await readFile(path.join(JS_DIR, file), "utf8");
  for (const match of script.matchAll(/["'`]([a-z][A-Za-z0-9_.]*)["'`]/g)) {
    if (baseKeys.has(match[1])) {
      usedKeys.add(match[1]);
    }
  }
}

// A key that names an object (an option list, for instance) covers its children.
for (const key of [...usedKeys]) {
  for (const candidate of baseKeys) {
    if (candidate.startsWith(`${key}.`)) {
      usedKeys.add(candidate);
    }
  }
}

const unknownKeys = [...usedKeys].filter((key) => !baseKeys.has(key) && !pluralGroups.has(key));
if (unknownKeys.length > 0) {
  problems += unknownKeys.length;
  console.error(`✗ ${unknownKeys.length} key(s) used but missing from ${BASE_LANGUAGE}: ${unknownKeys.join(", ")}`);
}

const unused = [...baseKeys].filter(
  (key) => !usedKeys.has(key) && !key.startsWith("meta.") && !pluralGroups.has(key)
);
if (unused.length > 0) {
  console.log(`ℹ ${unused.length} key(s) not referenced yet: ${unused.join(", ")}`);
}

if (problems > 0) {
  console.error(`\n${problems} problem(s) found.`);
  process.exitCode = 1;
} else {
  console.log(
    `\nAll good: ${Object.keys(languages).length} language(s), ${usedKeys.size} referenced key(s), ${dataFiles.length} data file(s).`
  );
}
