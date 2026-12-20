/**
 * Claire AI — XSS-Safe Markdown & URL Renderer
 * - Escapes all HTML special characters including single quotes (&#39;).
 * - Tokenizes inline code spans and hyperlinks BEFORE applying bold/italic
 *   formatting so URLs containing `_` or `*` can never corrupt attributes.
 */

export function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeUrl(url) {
  const trimmed = String(url || "").trim();
  if (
    /^(https?:\/\/|mailto:|tel:|index\.html|francophone-mobility\.html|#)/i.test(trimmed)
  ) {
    return trimmed;
  }
  return "#";
}

export function formatInlineMarkdown(escapedLine) {
  const tokens = [];
  const stash = (html) => {
    const id = `\u0000TOK${tokens.length}\u0000`;
    tokens.push(html);
    return id;
  };

  let s = String(escapedLine || "");

  // 1. Protect inline code spans first
  s = s.replace(/`([^`]+)`/g, (_, code) => stash(`<code>${code}</code>`));

  // 2. Protect Markdown links [label](url)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, rawUrl) => {
    const safe = sanitizeUrl(rawUrl);
    const extAttrs = /^https?:\/\//i.test(safe) ? ' target="_blank" rel="noopener noreferrer"' : "";
    return stash(`<a href="${escapeHtml(safe)}"${extAttrs}>${label}</a>`);
  });

  // 3. Protect bare https?:// URLs
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, prefix, url) => {
    const clean = url.replace(/[.,;!?]+$/, "");
    const trailing = url.slice(clean.length);
    const safe = sanitizeUrl(clean);
    return `${prefix}${stash(`<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${clean}</a>`)}${trailing}`;
  });

  // 4. Bold and italic on remaining plain text only (URLs & code are safely stashed)
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");

  // 5. Restore protected tokens
  s = s.replace(/\u0000TOK(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] || "");
  return s;
}

export function renderMarkdownSafe(markdownText) {
  const lines = escapeHtml(markdownText).replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inUl = false;
  let inOl = false;

  function closeLists() {
    if (inUl) {
      out.push("</ul>");
      inUl = false;
    }
    if (inOl) {
      out.push("</ol>");
      inOl = false;
    }
  }

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      return;
    }
    const ulMatch = /^[-*•]\s+(.*)$/.exec(trimmed);
    if (ulMatch) {
      if (inOl) {
        out.push("</ol>");
        inOl = false;
      }
      if (!inUl) {
        out.push("<ul>");
        inUl = true;
      }
      out.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
      return;
    }
    const olMatch = /^\d+\.\s+(.*)$/.exec(trimmed);
    if (olMatch) {
      if (inUl) {
        out.push("</ul>");
        inUl = false;
      }
      if (!inOl) {
        out.push("<ol>");
        inOl = true;
      }
      out.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
      return;
    }
    closeLists();
    const headingMatch = /^#{1,3}\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      out.push(`<p><strong>${formatInlineMarkdown(headingMatch[1])}</strong></p>`);
    } else {
      out.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
    }
  });

  closeLists();
  return out.join("");
}

export function renderSourcesStrip(sources) {
  if (!sources || !sources.length) return "";
  const unique = [];
  const seen = new Set();
  sources.forEach((s) => {
    if (s && s.url && !seen.has(s.url)) {
      seen.add(s.url);
      unique.push(s);
    }
  });
  if (!unique.length) return "";
  return `
    <p class="ai-sources-label"><strong>Sources:</strong></p>
    <div class="ai-link-row">
      ${unique
        .slice(0, 5)
        .map(
          (s) =>
            `<a href="${escapeHtml(sanitizeUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">${escapeHtml(s.title || s.label || s.url)} ↗</a>`
        )
        .join("")}
    </div>
  `;
}
