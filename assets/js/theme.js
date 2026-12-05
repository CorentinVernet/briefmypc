/**
 * Theme handling: system preference by default, explicit choice on toggle.
 * The choice is stored locally and never leaves the browser.
 */

const STORAGE_KEY = "briefmypc.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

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
function getActiveTheme() {
  return getStoredTheme() ?? getSystemTheme();
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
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
  const sync = () => {
    const isDark = getActiveTheme() === "dark";
    button.setAttribute("aria-pressed", String(isDark));
    label.textContent = isDark ? "Thème clair" : "Thème sombre";
  };

  applyTheme(getActiveTheme());
  sync();

  button.addEventListener("click", () => {
    toggleTheme();
    sync();
  });

  // Follow the system live, but only while the visitor has made no explicit choice.
  window.matchMedia(DARK_QUERY).addEventListener("change", () => {
    if (getStoredTheme() === null) {
      applyTheme(getSystemTheme());
      sync();
    }
  });
}

export { getStoredTheme, getActiveTheme, toggleTheme };