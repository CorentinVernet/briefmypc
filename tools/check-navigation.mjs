/**
 * Navigation and contact-step checks, run in a simulated browser (jsdom).
 *
 *   npm install --save-dev jsdom
 *   node tools/check-navigation.mjs
 *
 * It loads index.html (without its scripts), stubs fetch() with the local files,
 * boots the real application modules and walks through the hash routes.
 * Exit code 1 when a check fails.
 */

import { JSDOM } from "jsdom";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];

function check(label, condition) {
  console.log(`${condition ? "✓" : "✗"} ${label}`);
  if (!condition) {
    failures.push(label);
  }
}

const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const dom = new JSDOM(html, { url: "https://example.test/", pretendToBeVisual: true });
const { window } = dom;
const { document } = window;

Object.assign(globalThis, {
  window,
  document,
  CustomEvent: window.CustomEvent,
  HTMLButtonElement: window.HTMLButtonElement,
  HTMLElement: window.HTMLElement,
  HTMLSelectElement: window.HTMLSelectElement,
  HTMLInputElement: window.HTMLInputElement,
  HTMLTextAreaElement: window.HTMLTextAreaElement
});
Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
window.matchMedia = () => ({ matches: false, addEventListener() {} });
window.scrollTo = () => {};
window.HTMLElement.prototype.scrollIntoView = () => {};
globalThis.fetch = async (url) => {
  const file = path.join(root, String(url).replace(/^\//, ""));
  if (!fs.existsSync(file)) {
    return { ok: false, status: 404, json: async () => ({}) };
  }
  return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(file, "utf8")) };
};

const load = (file) => import(pathToFileURL(path.join(root, file)).href);
const i18n = await load("assets/js/i18n.js");
const questionnaire = await load("assets/js/questionnaire.js");
await i18n.initI18n();
await questionnaire.initQuestionnaire();

const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
const go = async (hash) => {
  window.location.hash = hash;
  await wait();
};
const visibleViews = () =>
  ["#view-landing", "#view-questionnaire", "#view-summary"].filter((id) => !document.querySelector(id).hidden);

/* 1. Exactly one view is visible, whatever the route history. */
check("start: only the landing view is visible", visibleViews().join() === "#view-landing");
await go("#/questionnaire");
check("#/questionnaire: only the questionnaire is visible", visibleViews().join() === "#view-questionnaire");
await go("#/summary");
check("#/summary: only the summary is visible", visibleViews().join() === "#view-summary");
await go("#/questionnaire");
check("back to the questionnaire: the summary is hidden again", visibleViews().join() === "#view-questionnaire");
await go("#/");
check("back to the landing page: the summary is hidden again", visibleViews().join() === "#view-landing");

/* 2. A language change re-renders the step on screen, not the hidden summary. */
await go("#/summary");
await go("#/step/contact");
const titleBefore = document.querySelector("#step-title")?.textContent;
await i18n.setLanguage("fr");
await wait();
const titleAfter = document.querySelector("#step-title")?.textContent;
check("language change translates the current step", Boolean(titleBefore) && titleBefore !== titleAfter);
await i18n.setLanguage("en");
await wait();

/* 3. Contact step: no "I don't know" on email and phone, one of the two is required. */
const data = JSON.parse(fs.readFileSync(path.join(root, "data/questionnaire.json"), "utf8"));
const contactFields = Object.fromEntries(
  data.steps.find((step) => step.id === "contact").sections.flatMap((section) => section.fields.map((field) => [field.id, field]))
);
check("email has no \"I don't know\" option", contactFields.email.unknownAllowed === false);
check("phone has no \"I don't know\" option", contactFields.phone.unknownAllowed === false);

await go("#/step/contact");
const unknownToggles = document.querySelectorAll('#step-content input[id$="-unknown"]').length;
check("no \"I don't know\" checkbox on the contact step", unknownToggles === 0);

function type(selector, value) {
  const input = document.querySelector(selector);
  input.value = value;
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
}
const submit = async () => {
  document.querySelector("#questionnaire-form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await wait();
};
const stillOnContact = () => window.location.hash === "#/step/contact";
const nameInput = '#step-content input[autocomplete="name"]';
const emailInput = '#step-content input[autocomplete="email"]';
const phoneInput = '#step-content input[autocomplete="tel"]';

type(nameInput, "Test Person");
await submit();
check("name only: the step is refused", stillOnContact());

type(emailInput, "not-an-email");
await submit();
check("invalid email: the step is refused", stillOnContact());

type(emailInput, "person@example.org");
await submit();
check("valid email only: the step is accepted", !stillOnContact());

await go("#/step/contact");
type(emailInput, "");
type(phoneInput, "+33 6 12 34 56 78");
await submit();
check("valid phone only: the step is accepted", !stillOnContact());

console.log(failures.length ? `\n${failures.length} check(s) failed.` : "\nAll navigation checks passed.");
process.exit(failures.length ? 1 : 0);
