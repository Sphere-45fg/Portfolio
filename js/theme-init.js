/**
 * Synchronous pre-paint theme initializer (loaded in <head> before CSS paint).
 * Eliminates dark-mode FOUC while staying 100% compatible with strict CSP (`script-src 'self'`).
 */
(function () {
  "use strict";
  try {
    var saved = localStorage.getItem("ajr-portfolio-theme");
    if (saved === "dark" || saved === "light") {
      document.documentElement.setAttribute("data-theme", saved);
      return;
    }
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  } catch {
    // Keep default light theme when storage is restricted
  }
})();
