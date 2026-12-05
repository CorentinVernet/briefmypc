/**
 * Application entry point.
 * Step 1 only boots the theme switch; the questionnaire engine arrives later.
 */

import { initThemeToggle } from "./theme.js";

function boot() {
  const toggle = document.querySelector("#theme-toggle");
  const label = document.querySelector("[data-theme-label]");

  if (toggle instanceof HTMLButtonElement && label instanceof HTMLElement) {
    initThemeToggle(toggle, label);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}