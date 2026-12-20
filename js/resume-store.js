/**
 * ============================================================================
 * SHARED RESUME DOCUMENT STORE, SANITIZED VERSIONING & EXPORT ENGINE
 * ============================================================================
 * - Builds the v1 baseline resume directly from single-source `window.PROFILE_DATA`
 *   (no hardcoded "Phone number :" placeholder; experience includes impact bullets).
 * - Sanitizes all HTML via `window.HtmlSanitizer` on save, load, and export.
 * - Uses shared `window.PortfolioBackend` (zero 404/405 console spam on GitHub Pages).
 * - Exports genuine OpenXML `.docx` files via `window.DocxExporter` (zero Word warnings)
 *   plus clean print-ready PDF sheets.
 */

(function () {
  "use strict";

  const STORAGE_KEY = "ajr-resume-versions-v2";

  function esc(str) {
    if (window.HtmlSanitizer) return window.HtmlSanitizer.escapeHtml(str);
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitize(html) {
    if (window.HtmlSanitizer) return window.HtmlSanitizer.sanitizeHtml(html);
    return String(html || "");
  }

  function buildOriginalResumeHtml() {
    const data = window.PROFILE_DATA || {};
    const cfgContact = (window.PORTFOLIO_CONFIG && window.PORTFOLIO_CONFIG.contact) || {};
    const cand = data.candidate || {};
    const contact = { ...(data.contact || {}), ...cfgContact };

    const fullName = esc((cand.fullName || "Asiimwe Jordan Reign").toUpperCase());
    const location = esc(contact.location || "Toronto, Ontario, Canada");
    const phone = String(contact.phone || "").trim();
    const email = esc(contact.email || "kimsoft132@gmail.com");
    const linkedin = esc(contact.linkedin || "https://www.linkedin.com/in/asiimwe-jordan-080859365");
    const portfolio = esc(contact.portfolioUrl || "https://sphere-45fg.github.io/Portfolio/");

    const contactParts = [location];
    if (phone) contactParts.push(esc(phone));
    contactParts.push(email);

    const certs = Array.isArray(data.certifications) ? data.certifications : [];
    const certsHtml = certs.map((c) => `<li>${esc(c.name)}</li>`).join("");

    const skills = Array.isArray(data.skills) ? data.skills : [];
    const skillsHtml = skills
      .map((s) => `<li><strong>${esc(s.group)}:</strong> ${esc((s.items || []).join(", "))}.</li>`)
      .join("");

    const projects = Array.isArray(data.projects) ? data.projects : [];
    const projectsHtml = projects
      .map((p, idx) => {
        const bullets = (p.resumeBullets || []).map((b) => `<li>${esc(b)}</li>`).join("");
        const tech = (p.tech || []).join(", ");
        return `
          <h3>${idx + 1}. ${esc((p.title || "").toUpperCase())}</h3>
          <ul>${bullets}</ul>
          ${tech ? `<p><strong>Technologies:</strong> ${esc(tech)}.</p>` : ""}
        `;
      })
      .join("");

    const experience = Array.isArray(data.experience) ? data.experience : [];
    const expHtml = experience
      .map((ex) => {
        const bullets = (ex.bullets || []).map((b) => `<li>${esc(b)}</li>`).join("");
        return `
          <p><strong>${esc(ex.role)}</strong><br>${esc(ex.organization)} | ${esc(ex.period)}</p>
          ${bullets ? `<ul>${bullets}</ul>` : ""}
        `;
      })
      .join("");

    const edu = data.education || {};
    const languages = Array.isArray(data.languages) ? data.languages : [];
    const langsHtml = languages
      .map((l) => `<li><strong>${esc(l.language)}:</strong> ${esc(l.resumeLine || l.detail)}</li>`)
      .join("");

    return sanitize(`
      <h1 class="doc-name">${fullName}</h1>
      <p class="doc-contact">${contactParts.join(" | ")}</p>
      <p class="doc-meta"><strong>LinkedIn:</strong> <a href="${linkedin}" target="_blank" rel="noopener noreferrer">${linkedin.replace(/^https?:\/\//i, "")}</a><br><strong>Portfolio / GitHub:</strong> <a href="${portfolio}" target="_blank" rel="noopener noreferrer">${portfolio}</a></p>
      <p class="doc-meta"><strong>Immigration Pathway:</strong> ${esc(cand.workAuthorization || "Francophone Mobility (Code C16) — LMIA-exempt outside Quebec.")}</p>
      <hr class="doc-divider">

      <h2>PROFESSIONAL SUMMARY</h2>
      <p>${esc(cand.summary || "")}</p>

      <h2>CERTIFICATIONS</h2>
      <ul>${certsHtml}</ul>

      <h2>TECHNICAL SKILLS</h2>
      <ul>${skillsHtml}</ul>

      <h2>IT SUPPORT PROJECTS</h2>
      ${projectsHtml}

      <h2>RELEVANT EXPERIENCE</h2>
      ${expHtml}

      <h2>EDUCATION</h2>
      <p><strong>${esc(edu.credential || "Uganda Certificate of Education (UCE)")}</strong><br>${esc(edu.level || "Secondary Education")}<br>Relevant Subject: ${esc(edu.relevantSubject || "Information and Communications Technology (ICT)")}.</p>

      <h2>LANGUAGES</h2>
      <ul>${langsHtml}</ul>
    `);
  }

  const ORIGINAL_RESUME_HTML = buildOriginalResumeHtml();

  const DEFAULT_SETTINGS = {
    fontFamily: "'Calibri', 'Inter', 'Segoe UI', Arial, sans-serif",
    fontSize: "11pt",
    lineHeight: "1.45",
    marginPreset: "normal"
  };

  function createInitialState() {
    return {
      currentIndex: 0,
      versions: [
        {
          id: "v1-original",
          versionNumber: 1,
          label: "Original Resume",
          note: "Initial baseline from data/profile.json",
          savedAt: new Date().toISOString(),
          html: ORIGINAL_RESUME_HTML,
          settings: { ...DEFAULT_SETTINGS }
        }
      ]
    };
  }

  function persistState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return { ok: true, quotaExceeded: false };
    } catch {
      // Attempt graceful pruning of middle versions (keep v1 + 10 most recent) if quota exceeded
      try {
        if (state.versions.length > 12) {
          const pruned = [state.versions[0], ...state.versions.slice(-10)];
          const prunedState = {
            currentIndex: Math.min(state.currentIndex, pruned.length - 1),
            versions: pruned
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(prunedState));
          return { ok: true, quotaExceeded: true };
        }
      } catch {
        // Storage unavailable or completely full
      }
      return { ok: false, quotaExceeded: true };
    }
  }

  function getState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.versions) && parsed.versions.length > 0) {
          const sanitizedVersions = parsed.versions.map((v) => ({
            ...v,
            html: sanitize(v.html)
          }));
          const idx = Math.max(0, Math.min(Number(parsed.currentIndex) || 0, sanitizedVersions.length - 1));
          return { currentIndex: idx, versions: sanitizedVersions };
        }
      }
    } catch {
      // Fall back to fresh initial state
    }
    const init = createInitialState();
    persistState(init);
    return init;
  }

  function getCurrentVersion() {
    const state = getState();
    return state.versions[state.currentIndex] || state.versions[0];
  }

  function getMutationHeaders() {
    if (window.ReignAuth && typeof window.ReignAuth.getAuthHeaders === "function") {
      return window.ReignAuth.getAuthHeaders(true);
    }
    return { "Content-Type": "application/json" };
  }

  function getReadAuthHeaders() {
    if (window.ReignAuth && typeof window.ReignAuth.getAuthHeaders === "function") {
      return window.ReignAuth.getAuthHeaders(false);
    }
    return {};
  }

  function getCredsMode(info) {
    return info && info.isCrossOrigin ? "omit" : "same-origin";
  }

  function getApiBase() {
    return window.PortfolioBackend ? window.PortfolioBackend.getApiBase() : "";
  }

  async function detectBackend() {
    if (window.PortfolioBackend) return window.PortfolioBackend.detect();
    return { available: false, llmConfigured: false, authConfigured: false };
  }

  async function syncFromBackend() {
    const info = await detectBackend();
    if (!info.available) return { synced: false, state: getState() };

    try {
      // Authenticated owner: pull full SQLite/D1 version history
      if (window.ReignAuth && window.ReignAuth.isAuthenticated()) {
        const res = await fetch(`${info.base}/api/resume/versions`, {
          cache: "no-store",
          credentials: getCredsMode(info),
          headers: getReadAuthHeaders()
        });
        if (res.ok) {
          const dbState = await res.json();
          if (dbState.versions && dbState.versions.length > 0) {
            dbState.versions = dbState.versions.map((v) => ({ ...v, html: sanitize(v.html) }));
            persistState(dbState);
            return { synced: true, state: dbState };
          }
        }
      }

      // Public visitors: pull current active sanitized resume from SQLite/D1
      const curRes = await fetch(`${info.base}/api/resume/current`, {
        cache: "no-store",
        credentials: getCredsMode(info)
      });
      if (curRes.ok) {
        const curData = await curRes.json();
        if (curData && curData.seeded && curData.version) {
          const cleanVer = { ...curData.version, html: sanitize(curData.version.html) };
          const state = getState();
          const idx = state.versions.findIndex((v) => v.versionNumber === cleanVer.versionNumber);
          if (idx >= 0) {
            state.versions[idx] = cleanVer;
            state.currentIndex = idx;
          } else {
            state.versions.push(cleanVer);
            state.currentIndex = state.versions.length - 1;
          }
          persistState(state);
          return { synced: true, state };
        }
      }
    } catch {
      // Fall back cleanly to local state
    }
    return { synced: false, state: getState() };
  }

  /**
   * Authoritative save: when backend is online, SQLite assigns the canonical
   * version number first (eliminating local/SQLite version number drift).
   */
  async function saveNewVersion(rawHtml, options = {}) {
    const cleanHtml = sanitize(rawHtml);
    const settings = { ...DEFAULT_SETTINGS, ...(options.settings || {}) };
    const info = await detectBackend();

    if (info.available) {
      const res = await fetch(`${info.base}/api/resume/versions`, {
        method: "POST",
        credentials: getCredsMode(info),
        headers: getMutationHeaders(),
        body: JSON.stringify({
          html: cleanHtml,
          label: (options.label || "").trim(),
          note: (options.note || "").trim(),
          settings
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Save failed (HTTP ${res.status})`);
      }
      const data = await res.json();
      if (data.state) {
        data.state.versions = data.state.versions.map((v) => ({ ...v, html: sanitize(v.html) }));
        const persisted = persistState(data.state);
        return {
          synced: true,
          state: data.state,
          version: data.version,
          storageWarning: !persisted.ok || persisted.quotaExceeded
        };
      }
    }

    // Offline / local fallback
    const state = getState();
    const nextNum = state.versions.reduce((m, v) => Math.max(m, Number(v.versionNumber) || 0), 0) + 1;
    const newVersion = {
      id: `v${nextNum}-${Date.now()}`,
      versionNumber: nextNum,
      label: (options.label || "").trim() || `Version ${nextNum}`,
      note: (options.note || "").trim() || "Saved in Resume Studio",
      savedAt: new Date().toISOString(),
      html: cleanHtml,
      settings
    };
    state.versions.push(newVersion);
    state.currentIndex = state.versions.length - 1;
    const persisted = persistState(state);
    return {
      synced: false,
      state,
      version: newVersion,
      storageWarning: !persisted.ok || persisted.quotaExceeded
    };
  }

  async function rollbackToIndex(targetIndex) {
    const info = await detectBackend();
    if (info.available) {
      const res = await fetch(`${info.base}/api/resume/rollback`, {
        method: "POST",
        credentials: getCredsMode(info),
        headers: getMutationHeaders(),
        body: JSON.stringify(typeof targetIndex === "number" ? { targetIndex } : {})
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return { ok: false, reason: err.error || "Rollback failed." };
      }
      const data = await res.json();
      if (data.state) {
        data.state.versions = data.state.versions.map((v) => ({ ...v, html: sanitize(v.html) }));
        persistState(data.state);
      }
      return { ok: true, synced: true, version: data.version, state: data.state };
    }

    const state = getState();
    const idx = typeof targetIndex === "number" ? targetIndex : state.currentIndex - 1;
    if (idx < 0 || idx >= state.versions.length) {
      return { ok: false, reason: "Already on Original Resume (v1).", state };
    }
    state.currentIndex = idx;
    persistState(state);
    return { ok: true, synced: false, version: state.versions[idx], state };
  }

  function getMarginCss(preset) {
    if (preset === "narrow") return "0.5in";
    if (preset === "wide") return "1.1in";
    return "0.8in";
  }

  function buildStandaloneHtml(versionObj) {
    const v = versionObj || getCurrentVersion();
    const s = { ...DEFAULT_SETTINGS, ...(v.settings || {}) };
    const margin = getMarginCss(s.marginPreset);
    const cleanHtml = sanitize(v.html);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Asiimwe Jordan Reign — Resume (v${esc(v.versionNumber)})</title>
  <style>
    @page { size: letter; margin: ${margin}; }
    body {
      margin: 0;
      padding: ${margin};
      background: #ffffff;
      color: #111111;
      font-family: ${s.fontFamily};
      font-size: ${s.fontSize};
      line-height: ${s.lineHeight};
    }
    @media print { body { padding: 0; } }
    h1.doc-name, h1 { font-size: 22pt; font-weight: 800; letter-spacing: 0.02em; margin: 0 0 8pt; color: #000000; line-height: 1.15; }
    h2 { font-size: 13pt; font-weight: 800; letter-spacing: 0.03em; text-transform: uppercase; margin: 14pt 0 6pt; color: #000000; border-bottom: 1px solid #cbd5e1; padding-bottom: 3pt; }
    h3 { font-size: 10.5pt; font-weight: 700; margin: 10pt 0 4pt; color: #000000; }
    p { margin: 0 0 6pt; }
    p.doc-contact, p.doc-meta { margin: 0 0 5pt; font-size: 10pt; }
    hr.doc-divider, hr { border: none; border-top: 1px solid #cbd5e1; margin: 10pt 0 12pt; }
    ul, ol { margin: 3pt 0 8pt; padding-left: 18pt; }
    li { margin-bottom: 3pt; }
    a { color: #0f766e; text-decoration: none; }
    table { width: 100%; border-collapse: collapse; margin: 8pt 0; }
    td, th { border: 1px solid #cbd5e1; padding: 5pt 7pt; text-align: left; vertical-align: top; }
  </style>
</head>
<body>
${cleanHtml}
</body>
</html>`;
  }

  function downloadAsPdfPrint(versionObj) {
    const v = versionObj || getCurrentVersion();
    const docHtml = buildStandaloneHtml(v);

    const existing = document.getElementById("ajr-resume-print-frame");
    if (existing) existing.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "ajr-resume-print-frame";
    iframe.setAttribute("aria-hidden", "true");
    iframe.className = "sr-print-frame";
    iframe.srcdoc = docHtml;
    document.body.appendChild(iframe);

    iframe.addEventListener("load", () => {
      setTimeout(() => {
        if (iframe.contentWindow) {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        }
      }, 150);
    });
  }

  function downloadAsWordDocx(versionObj) {
    const v = versionObj || getCurrentVersion();
    const cleanHtml = sanitize(v.html);
    const filename = `Asiimwe-Jordan-Reign-Resume-v${v.versionNumber}.docx`;

    if (window.DocxExporter && typeof window.DocxExporter.downloadDocx === "function") {
      window.DocxExporter.downloadDocx(cleanHtml, filename, v.settings || DEFAULT_SETTINGS);
      return;
    }

    // Fallback clean HTML download if DocxExporter script wasn't loaded
    const docHtml = buildStandaloneHtml(v);
    const blob = new Blob([docHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Asiimwe-Jordan-Reign-Resume-v${v.versionNumber}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function formatTimestamp(iso) {
    try {
      return new Date(iso).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return iso || "";
    }
  }

  window.ResumeStore = {
    ORIGINAL_RESUME_HTML,
    DEFAULT_SETTINGS,
    getState,
    getCurrentVersion,
    saveNewVersion,
    rollbackToIndex,
    detectBackend,
    syncFromBackend,
    buildStandaloneHtml,
    downloadAsPdfPrint,
    downloadAsWordDocx,
    formatTimestamp
  };
})();
