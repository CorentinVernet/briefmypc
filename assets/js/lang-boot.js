/**
 * Runs before the page is painted (classic, blocking script).
 *
 * 1. Picks the language as early as possible and sets <html lang> so that screen
 *    readers and search engines get the right language during loading.
 * 2. Avoids a "flash of English": the HTML carries English as the base language,
 *    so for visitors who need another language the page is hidden until the
 *    translations are applied. A safety timer reveals it anyway if the module
 *    never runs, so the English content is never lost.
 *
 * The detection logic is duplicated in assets/js/i18n.js on purpose (a classic
 * script cannot import a module); both must stay in sync.
 */
(function () {
  "use strict";

  var SUPPORTED_LANGUAGES = ["en", "fr", "es", "de", "it", "pt"];
  var FALLBACK_LANGUAGE = "en";
  var STORAGE_KEY = "briefmypc.lang";
  var PENDING_ATTRIBUTE = "data-i18n-pending";
  var REVEAL_FALLBACK_MS = 2500;

  function normalize(code) {
    return typeof code === "string" ? code.trim().toLowerCase().split("-")[0] : "";
  }

  function fromUrl() {
    try {
      var value = normalize(new URLSearchParams(window.location.search).get("lang"));
      return SUPPORTED_LANGUAGES.indexOf(value) !== -1 ? value : "";
    } catch (error) {
      return "";
    }
  }

  function fromStorage() {
    try {
      var value = normalize(window.localStorage.getItem(STORAGE_KEY));
      return SUPPORTED_LANGUAGES.indexOf(value) !== -1 ? value : "";
    } catch (error) {
      return "";
    }
  }

  function fromBrowser() {
    var candidates = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
    for (var index = 0; index < candidates.length; index += 1) {
      var value = normalize(candidates[index]);
      if (SUPPORTED_LANGUAGES.indexOf(value) !== -1) {
        return value;
      }
    }
    return "";
  }

  var language = fromUrl() || fromStorage() || fromBrowser() || FALLBACK_LANGUAGE;

  // Shared with assets/js/i18n.js so the detection runs only once.
  window.__BRIEFMYPC_LANGUAGE__ = language;
  document.documentElement.lang = language;

  if (language !== FALLBACK_LANGUAGE) {
    document.documentElement.setAttribute(PENDING_ATTRIBUTE, "true");
    window.setTimeout(function () {
      document.documentElement.removeAttribute(PENDING_ATTRIBUTE);
    }, REVEAL_FALLBACK_MS);
  }
})();