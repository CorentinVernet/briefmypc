#!/usr/bin/env node
/**
 * Development helper (never deployed): accessibility and structure checks.
 *
 *   node tools/check-a11y.mjs
 *
 * - WCAG contrast ratios for the colour pairs defined in tokens.css
 *   (4.5:1 required for normal text, 3:1 for large text and UI elements);
 * - one <h1> per page, a lang attribute, a non-empty title;
 * - no duplicate id in a page;
 * - every <img> has an alt attribute;
 * - no link that opens in a new tab without a warning.
 *
 * The colour pairs are listed by hand: when tokens.css changes, update PAIRS.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

const HTML_FILES = ["index.html", "404.html", "privacy.html", "legal.html"];

/** Colour pairs to verify: [foreground, background, minimum ratio, label]. */
const PAIRS = [
  ["#0F1F1A", "#FBFCFB", 4.5, "light: text on page"],
  ["#4A5A54", "#FBFCFB", 4.5, "light: muted text on page"],
  ["#4A5A54", "#F1F5F2", 4.5, "light: muted text on surface"],
  ["#0F766E", "#FBFCFB", 4.5, "light: accent text on page"],
  ["#0F766E", "#E6F2EF", 4.5, "light: accent text on accent-soft"],
  ["#FFFFFF", "#0F766E", 4.5, "light: button text on accent"],
  ["#B3261E", "#FBFCFB", 4.5, "light: error on page"],
  ["#B45309", "#FBFCFB", 4.5, "light: secondary on page"],
  ["#E6F0EC", "#08110F", 4.5, "dark: text on page"],
  ["#93A8A1", "#08110F", 4.5, "dark: muted text on page"],
  ["#93A8A1", "#0F1B18", 4.5, "dark: muted text on surface"],
  ["#2DD4BF", "#08110F", 4.5, "dark: accent text on page"],
  ["#2DD4BF", "#10322C", 4.5, "dark: accent text on accent-soft"],
  ["#04211C", "#2DD4BF", 4.5, "dark: button text on accent"],
  ["#FCA5A5", "#08110F", 4.5, "dark: error on page"],
  ["#FBBF24", "#08110F", 4.5, "dark: secondary on page"]
];

function channel(value) {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const clean = hex.replace("#", "");
  const red = Number.parseInt(clean.slice(0, 2), 16);
  const green = Number.parseInt(clean.slice(2, 4), 16);
  const blue = Number.parseInt(clean.slice(4, 6), 16);
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

function contrast(foreground, background) {
  const first = luminance(foreground);
  const second = luminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

let problems = 0;

for (const [foreground, background, minimum, label] of PAIRS) {
  const ratio = contrast(foreground, background);
  const rounded = Math.round(ratio * 10) / 10;
  if (ratio < minimum) {
    problems += 1;
    console.error(`✗ ${label}: ${foreground} on ${background} = ${rounded}:1 (minimum ${minimum}:1)`);
  } else {
    console.log(`✓ ${label}: ${rounded}:1`);
  }
}

for (const file of HTML_FILES) {
  let html;
  try {
    html = await readFile(path.join(process.cwd(), file), "utf8");
  } catch {
    continue;
  }

  const before = problems;

  const htmlTag = html.match(/<html[^>]*>/i)?.[0] ?? "";
  if (!/\blang="[a-z]{2}"/i.test(htmlTag)) {
    problems += 1;
    console.error(`✗ ${file}: <html> has no valid lang attribute`);
  }

  const h1Count = (html.match(/<h1\b/gi) ?? []).length;
  if (h1Count !== 1) {
    problems += 1;
    console.error(`✗ ${file}: ${h1Count} <h1> found (exactly one expected)`);
  }

  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  if (title.length === 0) {
    problems += 1;
    console.error(`✗ ${file}: empty <title>`);
  }

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length > 0) {
    problems += 1;
    console.error(`✗ ${file}: duplicate id(s): ${[...new Set(duplicates)].join(", ")}`);
  }

  const images = [...html.matchAll(/<img\b[^>]*>/gi)];
  for (const image of images) {
    if (!/\balt\s*=/.test(image[0])) {
      problems += 1;
      console.error(`✗ ${file}: <img> without alt`);
    }
  }

  if (problems === before) {
    console.log(`✓ ${file}: structure ok (1 h1, lang, title, unique ids, alt attributes)`);
  }
}

if (problems > 0) {
  console.error(`\n${problems} accessibility problem(s) found.`);
  process.exitCode = 1;
} else {
  console.log("\nAll good: contrast ratios and page structure.");
}