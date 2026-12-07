/**
 * Theme handling: system preference by default, explicit choice on toggle.
 * The choice is stored locally and never leaves the browser.
 */

import { t } from "./i18n.js";

const STORAGE_KEY = "briefmypc.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** @type {HTMLButtonElement | null} */
let toggleButton = null;
/** @type {HTMLElement | null} */
let toggleLabel = null;

/** @returns {"light" | "dark" | null} The stored choice, or null when following the system. */
function getStoredTheme() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function storeTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignore: the theme still applies for the current page view.
  }
}

function getSystemTheme() {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** @returns {"light" | "dark"} The theme currently in effect. */
export function getActiveTheme() {
  return getStoredTheme() ?? getSystemTheme();
}

/**
 * Reflects the theme on the document.
 * A null value means "follow the system": the attribute is removed so that the
 * CSS media query keeps control and adapts live to the operating system.
 * @param {"light" | "dark" | null} theme
 */
function applyTheme(theme) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.setAttribute("data-theme", theme);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

/** Updates the button state and its (translated) label. */
function sync() {
  if (!toggleButton || !toggleLabel) {
    return;
  }
  // Only one mechanism is kept: the label says what the button will do
  // ("Dark theme" / "Light theme"). Adding aria-pressed on top of it would make
  // screen readers announce two different meanings for the same button.
  const isDark = getActiveTheme() === "dark";
  toggleLabel.textContent = isDark ? t("header.themeToLight") : t("header.themeToDark");
}

/** Re-reads the label, for instance after a language change. */
export function refreshThemeLabel() {
  sync();
}

function toggleTheme() {
  const next = getActiveTheme() === "dark" ? "light" : "dark";
  storeTheme(next);
  applyTheme(next);
  return next;
}

/**
 * Wires the toggle button and its label.
 * @param {HTMLButtonElement} button
 * @param {HTMLElement} label
 */
export function initThemeToggle(button, label) {
  toggleButton = button;
  toggleLabel = label;

  // No stored choice: leave the attribute off, the CSS media query follows the system.
  applyTheme(getStoredTheme());
  sync();

  button.addEventListener("click", () => {
    toggleTheme();
    sync();
  });

  // The CSS already reacts to system changes; only the button label needs updating.
  window.matchMedia(DARK_QUERY).addEventListener("change", () => {
    if (getStoredTheme() === null) {
      sync();
    }
  });
}