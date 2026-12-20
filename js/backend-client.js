/**
 * ============================================================================
 * SHARED BACKEND DETECTOR (LOCAL PYTHON/SQLITE OR CLOUDFLARE D1 WORKER)
 * ============================================================================
 * - On localhost/127.0.0.1: probes local same-origin `/api/health` first; if no
 *   local Python server is running, falls back to `config.backendUrl` (Cloudflare D1).
 * - On GitHub Pages (public HTTPS): goes straight to `config.backendUrl` without
 *   ever calling same-origin `/api/*` (zero 404/405 console spam!).
 * - Caches a single `window.__BACKEND_PROMISE__` across all scripts on the page.
 */

(function () {
  "use strict";

  let activeBase = "";
  let activeCrossOrigin = false;

  function isLocalHostOrigin() {
    if (window.location.protocol === "file:") return false;
    const host = (window.location.hostname || "").toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  }

  function getConfiguredCloudUrl() {
    const cfg = window.PORTFOLIO_CONFIG || {};
    return String(cfg.backendUrl || "").trim().replace(/\/+$/, "");
  }

  async function probeEndpoint(base, isCrossOrigin) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
    try {
      const res = await fetch(`${base}/api/health`, {
        cache: "no-store",
        credentials: isCrossOrigin ? "omit" : "same-origin",
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !data.ok) return null;
      return {
        available: true,
        mode: data.mode || (isCrossOrigin ? "cloudflare-d1" : "python-sqlite"),
        llmConfigured: Boolean(data.llmConfigured),
        authConfigured: Boolean(data.authConfigured),
        mfaType: data.mfaType || "totp",
        base,
        isCrossOrigin
      };
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function getApiBase() {
    return activeBase;
  }

  function isCrossOrigin() {
    return activeCrossOrigin;
  }

  function detect() {
    if (window.__BACKEND_PROMISE__) {
      return window.__BACKEND_PROMISE__;
    }

    const cfg = window.PORTFOLIO_CONFIG || {};
    if (cfg.enableLocalBackend === false) {
      window.__BACKEND_PROMISE__ = Promise.resolve({
        available: false,
        mode: "static",
        llmConfigured: false,
        authConfigured: false,
        mfaType: "totp",
        base: "",
        isCrossOrigin: false
      });
      return window.__BACKEND_PROMISE__;
    }

    const cloudUrl = getConfiguredCloudUrl();

    window.__BACKEND_PROMISE__ = (async () => {
      // 1. On localhost/127.0.0.1, try local Python+SQLite first
      if (isLocalHostOrigin()) {
        const localRes = await probeEndpoint("", false);
        if (localRes) {
          activeBase = "";
          activeCrossOrigin = false;
          return localRes;
        }
      }

      // 2. Otherwise use configured Cloudflare D1 API Worker (works on GitHub Pages + Live Preview)
      if (cloudUrl && window.location.protocol !== "file:") {
        const cloudRes = await probeEndpoint(cloudUrl, true);
        if (cloudRes) {
          activeBase = cloudUrl;
          activeCrossOrigin = true;
          return cloudRes;
        }
      }

      return {
        available: false,
        mode: "static",
        llmConfigured: false,
        authConfigured: false,
        mfaType: "totp",
        base: "",
        isCrossOrigin: false
      };
    })();

    return window.__BACKEND_PROMISE__;
  }

  window.PortfolioBackend = {
    getApiBase,
    isCrossOrigin,
    detect
  };
})();
