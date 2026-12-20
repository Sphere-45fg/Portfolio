/**
 * ============================================================================
 * STRICT ALLOWLIST HTML SANITIZER & ESCAPING UTILITIES
 * ============================================================================
 * Defense-in-depth XSS protection for resume rendering, Resume Studio paste
 * and save flows, and dynamic UI templates.
 */

(function () {
  "use strict";

  const ALLOWED_TAGS = new Set([
    "H1", "H2", "H3", "P", "BR", "HR", "UL", "OL", "LI",
    "STRONG", "B", "EM", "I", "U", "S", "SUP", "SUB",
    "A", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "SPAN", "DIV"
  ]);

  const DROP_CONTENT_TAGS = new Set([
    "SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH",
    "NOSCRIPT", "TEMPLATE", "FORM", "INPUT", "TEXTAREA", "SELECT", "OPTION",
    "META", "LINK", "BASE"
  ]);

  const SAFE_CLASS_RE = /^[a-zA-Z0-9_\- ]{1,64}$/;
  const SAFE_STYLE_PROPS = {
    "text-align": /^(left|right|center|justify)$/i,
    color: /^(#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i,
    "background-color": /^(#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|transparent)$/i,
    "font-weight": /^(normal|bold|[1-9]00)$/i,
    "font-style": /^(normal|italic)$/i,
    "text-decoration": /^(none|underline|line-through)$/i
  };

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isSafeHref(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    return /^(https?:\/\/|mailto:)/i.test(trimmed);
  }

  function sanitizeInlineStyle(rawStyle) {
    const low = String(rawStyle || "").toLowerCase();
    if (/url\(|expression\(|javascript:|@import|behavior:/.test(low)) {
      return "";
    }
    const safe = [];
    String(rawStyle || "")
      .split(";")
      .forEach((decl) => {
        const idx = decl.indexOf(":");
        if (idx === -1) return;
        const prop = decl.slice(0, idx).trim().toLowerCase();
        const val = decl.slice(idx + 1).trim();
        const rx = SAFE_STYLE_PROPS[prop];
        if (rx && rx.test(val)) {
          safe.push(`${prop}: ${val}`);
        }
      });
    return safe.join("; ");
  }

  function sanitizeNodeTree(node, targetDoc) {
    if (node.nodeType === Node.TEXT_NODE) {
      return targetDoc.createTextNode(node.nodeValue || "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const tag = node.tagName.toUpperCase();
    if (DROP_CONTENT_TAGS.has(tag)) {
      return null;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      // Unwrap disallowed container tags while preserving safe children
      const frag = targetDoc.createDocumentFragment();
      Array.from(node.childNodes).forEach((child) => {
        const cleanChild = sanitizeNodeTree(child, targetDoc);
        if (cleanChild) frag.appendChild(cleanChild);
      });
      return frag;
    }

    const cleanEl = targetDoc.createElement(tag.toLowerCase());

    const cls = node.getAttribute("class");
    if (cls && SAFE_CLASS_RE.test(cls.trim())) {
      cleanEl.setAttribute("class", cls.trim());
    }

    const style = node.getAttribute("style");
    if (style) {
      const safeStyle = sanitizeInlineStyle(style);
      if (safeStyle) cleanEl.setAttribute("style", safeStyle);
    }

    if (tag === "A") {
      const href = (node.getAttribute("href") || "").trim();
      if (isSafeHref(href)) {
        cleanEl.setAttribute("href", href);
        if (node.getAttribute("target") === "_blank" || /^https?:\/\//i.test(href)) {
          cleanEl.setAttribute("target", "_blank");
          cleanEl.setAttribute("rel", "noopener noreferrer");
        }
      }
    } else if (tag === "TD" || tag === "TH") {
      ["colspan", "rowspan"].forEach((attr) => {
        const raw = (node.getAttribute(attr) || "").trim();
        if (/^\d+$/.test(raw)) {
          const num = parseInt(raw, 10);
          if (num >= 1 && num <= 10) cleanEl.setAttribute(attr, String(num));
        }
      });
    }

    Array.from(node.childNodes).forEach((child) => {
      const cleanChild = sanitizeNodeTree(child, targetDoc);
      if (cleanChild) cleanEl.appendChild(cleanChild);
    });

    return cleanEl;
  }

  function sanitizeHtml(dirtyHtml) {
    if (!dirtyHtml) return "";
    if (typeof DOMParser === "undefined") {
      return escapeHtml(dirtyHtml);
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<body>${String(dirtyHtml)}</body>`, "text/html");
    const outDoc = document.implementation.createHTMLDocument("");
    const container = outDoc.createElement("div");

    Array.from(doc.body.childNodes).forEach((node) => {
      const clean = sanitizeNodeTree(node, outDoc);
      if (clean) container.appendChild(clean);
    });

    return container.innerHTML.trim();
  }

  window.HtmlSanitizer = {
    escapeHtml,
    isSafeHref,
    sanitizeHtml
  };
})();
