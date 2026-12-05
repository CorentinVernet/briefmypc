/**
 * Application entry point.
 * Boots the language, then the theme switch, the language selector and the
 * questionnaire engine. Export features arrive in a later step.
 */

import { initI18n, setLanguage, loadLanguageNames, getActiveLanguage } from "./i18n.js";
import { initThemeToggle, refreshThemeLabel } from "./theme.js";
import { initQuestionnaire } from "./questionnaire.js";

/**
 * Fills the language selector with every available language.
 * @param {HTMLSelectElement} select
 */
async function fillLanguageSelector(select) {
  const languages = await loadLanguageNames();
  const current = getActiveLanguage();

  select.replaceChildren(
    ...languages.map(({ code, name }) => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = name;
      option.lang = code;
      return option;
    })
  );

  select.value = languages.some(({ code }) => code === current) ? current : languages[0]?.code ?? "";
}

async function boot() {
  await initI18n();

  const themeToggle = document.querySelector("#theme-toggle");
  const themeLabel = document.querySelector("[data-theme-label]");
  if (themeToggle instanceof HTMLButtonElement && themeLabel instanceof HTMLElement) {
    initThemeToggle(themeToggle, themeLabel);
  }

  const select = document.querySelector("#language-select");
  if (select instanceof HTMLSelectElement) {
    await fillLanguageSelector(select);

    select.addEventListener("change", async () => {
      const applied = await setLanguage(select.value);
      if (!applied) {
        select.value = getActiveLanguage();
      }
    });

    document.addEventListener("i18n:change", async () => {
      refreshThemeLabel();
      await fillLanguageSelector(select);
    });
  }

  await initQuestionnaire();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}