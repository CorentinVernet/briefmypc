/**
 * Applies the stored theme before the first paint.
 * Loaded as a classic (blocking) script on purpose: modules are deferred, which
 * would let the browser paint the system theme before the user choice applies.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "briefmypc.theme";

  try {
    var stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      document.documentElement.setAttribute("data-theme", stored);
    }
  } catch (error) {
    // Storage can be unavailable (private mode, blocked cookies): keep the system theme.
  }
})();