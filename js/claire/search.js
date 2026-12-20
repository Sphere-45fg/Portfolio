/**
 * Claire AI — Multi-Source Live Web Search & Grounding
 * - Uses shared window.PortfolioBackend so zero 404s occur on GitHub Pages.
 * - Respects Stack Exchange API `backoff` response fields to protect IP quota.
 * - Skips live Web RAG on short conversational follow-ups.
 */

import { escapeHtml, sanitizeUrl } from "./markdown.js";
import {
  classifyClientIntent,
  cleanSearchTopic,
  isConversationalFollowUp,
  normalizeTypos,
  tokenizeClientQuery
} from "./glossary.js";

const stackExchangeBackoffUntil = new Map();

function decodeEntities(str) {
  return String(str || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJsonQuick(url, timeoutMs = 4200) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function queryPythonDeepResearch(rawQuery) {
  if (typeof window === "undefined" || !window.PortfolioBackend) return null;
  const info = await window.PortfolioBackend.detect();
  if (!info.available || info.mode !== "python-sqlite") return null;
  try {
    const base = window.PortfolioBackend.getApiBase();
    const data = await fetchJsonQuick(`${base}/api/research?q=${encodeURIComponent(rawQuery)}`, 8000);
    if (data && (data.directAnswer || (Array.isArray(data.sources) && data.sources.length))) {
      return data;
    }
  } catch {
    // Graceful static fallback
  }
  return null;
}

function pickBestWikipediaHit(topic, hits) {
  const lowerTopic = topic.toLowerCase();
  const tokens = tokenizeClientQuery(topic);
  const techKeywords = /(programming|software|computing|computer|network|protocol|operating system|cybersecurity|security|database|cloud|server|internet|technology|framework|language|linux|windows|api|encryption|certificate|it\b|immigration|canada)/i;
  const popCulturePenalty = /(comedy|film|troupe|character|album|song|band|episode|fictional|youtuber|novel|tv series|actor|footballer|singer|disambiguation)/i;
  const wantsPopCulture = /(movie|film|band|song|album|comedy|actor|novel|game|character|tv)/i.test(lowerTopic);

  return hits
    .map((hit, idx) => {
      const titleLower = (hit.title || "").toLowerCase();
      const snipLower = decodeEntities(hit.snippet).toLowerCase();
      let score = 10 - idx;

      if (titleLower === lowerTopic) score += 26;
      else if (titleLower.startsWith(`${lowerTopic} (`)) score += 20;
      else if (titleLower.includes(lowerTopic)) score += 12;

      if (tokens.length) {
        const hitsCount = tokens.filter((t) => titleLower.includes(t) || snipLower.includes(t)).length;
        score += (hitsCount / tokens.length) * 14;
      }
      if (techKeywords.test(titleLower)) score += 14;
      if (techKeywords.test(snipLower)) score += 6;
      if (!wantsPopCulture && (popCulturePenalty.test(titleLower) || popCulturePenalty.test(snipLower))) {
        score -= 22;
      }
      return { hit, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((s) => s.hit);
}

async function queryWikipediaSource(topic) {
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&srlimit=6&utf8=1&format=json&origin=*`;
  const data = await fetchJsonQuick(searchUrl);
  const rawHits = (data && data.query && data.query.search) || [];
  if (!rawHits.length) return [];

  const ranked = pickBestWikipediaHit(topic, rawHits);
  const items = [];
  for (const candidate of ranked.slice(0, 3)) {
    if (items.length >= 2) break;
    let extract = decodeEntities(candidate.snippet);
    let pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(candidate.title.replace(/ /g, "_"))}`;
    let pageTitle = candidate.title;
    try {
      const sum = await fetchJsonQuick(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(candidate.title)}`,
        3200
      );
      if (sum && sum.type === "disambiguation") continue;
      if (sum && sum.extract) extract = sum.extract;
      if (sum && sum.title) pageTitle = sum.title;
      if (sum && sum.content_urls && sum.content_urls.desktop && sum.content_urls.desktop.page) {
        pageUrl = sum.content_urls.desktop.page;
      }
    } catch {
      // Keep snippet
    }
    if (extract) {
      items.push({ source: "Wikipedia", badge: "Encyclopedia", title: pageTitle, snippet: extract, url: pageUrl });
    }
  }
  return items;
}

export async function queryStackExchangeExcerpts(query, site, fetchImpl = fetchJsonQuick) {
  const backoffUntil = stackExchangeBackoffUntil.get(site) || 0;
  if (Date.now() < backoffUntil) {
    return [];
  }
  const seUrl = `https://api.stackexchange.com/2.3/search/excerpts?order=desc&sort=relevance&q=${encodeURIComponent(
    query
  )}&accepted=True&pagesize=3&site=${encodeURIComponent(site)}`;
  const data = await fetchImpl(seUrl);

  // Respect Stack Exchange API backoff field strictly
  if (data && typeof data.backoff === "number" && data.backoff > 0) {
    stackExchangeBackoffUntil.set(site, Date.now() + data.backoff * 1000);
  }
  if (data && typeof data.quota_remaining === "number" && data.quota_remaining <= 5) {
    stackExchangeBackoffUntil.set(site, Date.now() + 15 * 60 * 1000);
  }

  const items = (data && data.items) || [];
  const label = site === "stackoverflow" ? "Stack Overflow" : "Super User";
  return items
    .filter((it) => it && it.question_id && (it.excerpt || it.body))
    .slice(0, 2)
    .map((it) => ({
      source: label,
      badge: "Verified Q&A",
      title: decodeEntities(it.title || query),
      snippet: decodeEntities(it.excerpt || it.body),
      url: `https://${site}.com/q/${it.question_id}`
    }));
}

async function queryMdnSource(topic) {
  const mdnUrl = `https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(topic)}&size=2`;
  const data = await fetchJsonQuick(mdnUrl);
  const docs = (data && data.documents) || [];
  return docs.slice(0, 2).map((d) => ({
    source: "MDN Web Docs",
    badge: "Official Docs",
    title: d.title,
    snippet: decodeEntities(d.summary) || "Official web & protocol documentation on MDN.",
    url: `https://developer.mozilla.org${d.mdn_url}`
  }));
}

async function queryGitHubSource(topic) {
  const ghUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(topic)}&sort=stars&per_page=2`;
  const data = await fetchJsonQuick(ghUrl);
  const repos = (data && data.items) || [];
  return repos.slice(0, 2).map((r) => ({
    source: "GitHub",
    badge: "Open Source",
    title: r.full_name,
    snippet: `${r.description || "Open-source repository"} (${Number(r.stargazers_count || 0).toLocaleString()} ★)`,
    url: r.html_url
  }));
}

function scoreClientSearchResult(item, rawQuery, topic, tokens, intent) {
  const title = (item.title || "").toLowerCase();
  const snippet = (item.snippet || "").toLowerCase();
  const combined = `${title} ${snippet}`;
  const lowerTopic = topic.toLowerCase();
  let score = 0;

  if (lowerTopic && title === lowerTopic) score += 26;
  else if (lowerTopic && title.includes(lowerTopic)) score += 16;
  else if (lowerTopic && snippet.includes(lowerTopic)) score += 9;

  if (tokens.length) {
    const titleHits = tokens.filter((t) => title.includes(t)).length;
    const bodyHits = tokens.filter((t) => combined.includes(t)).length;
    score += titleHits * 5 + (bodyHits / tokens.length) * 18;
    if (bodyHits === 0) score -= 25;
  }

  if (intent === "howto" && (item.source === "Super User" || item.source === "Stack Overflow")) score += 12;
  if (intent === "webdev" && item.source === "MDN Web Docs") score += 14;
  if (intent === "definition" && item.source === "Wikipedia") score += 10;
  if (intent === "opensource" && item.source === "GitHub") score += 12;
  if (intent === "canada_ircc" && /canada\.ca/i.test(item.url || "")) score += 16;
  if (snippet.length < 40) score -= 8;

  if (!/(movie|film|band|song|album|comedy|actor|novel|game|character|tv)/i.test(rawQuery)) {
    if (/(comedy troupe|fictional character|1975 comedy|television series|studio album|youtuber)/i.test(combined)) {
      score -= 24;
    }
  }
  return score;
}

export async function searchWebOnline(rawQuery) {
  const normalized = normalizeTypos(rawQuery);
  const intent = classifyClientIntent(normalized);
  const topic =
    intent === "howto" || intent === "comparison"
      ? normalized.replace(/^(please\s+)?(search\s+online(\s+for)?|look\s+up|google)\s+/i, "").replace(/[?!.]+$/g, "").trim()
      : cleanSearchTopic(normalized) || normalized;

  if (!topic) return null;

  const isCanadaTopic = intent === "canada_ircc";
  const ddgUrl = `https://duckduckgo.com/?q=${encodeURIComponent(topic)}`;

  // 1. Local Python Backend Deep Research (skipped automatically on GitHub Pages)
  const serverBundle = await queryPythonDeepResearch(topic);
  if (serverBundle && serverBundle.directAnswer) {
    const sources = Array.isArray(serverBundle.sources) ? serverBundle.sources : [];
    const highlights = Array.isArray(serverBundle.highlights) ? serverBundle.highlights : [];
    const readNote =
      serverBundle.pagesRead > 0
        ? ` · Read ${serverBundle.pagesRead} live page${serverBundle.pagesRead > 1 ? "s" : ""}`
        : "";

    const highlightHtml = highlights.length
      ? `<ul>${highlights.map((h) => `<li><strong>${escapeHtml(h.source)}:</strong> ${escapeHtml(h.text)}</li>`).join("")}</ul>`
      : "";

    const sourceButtons = [
      ...sources.slice(0, 4).map(
        (r) =>
          `<a href="${escapeHtml(sanitizeUrl(r.url))}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">${escapeHtml(r.source)}: ${escapeHtml((r.title || "").slice(0, 30))}${(r.title || "").length > 30 ? "…" : ""} ↗</a>`
      ),
      isCanadaTopic
        ? `<a href="https://www.canada.ca/en/sr/srb.html?q=${encodeURIComponent(topic)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Canada.ca ↗</a>`
        : `<a href="${ddgUrl}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">More Results ↗</a>`
    ].join("");

    return {
      html: `
        <div class="ai-callout"><strong>${escapeHtml(serverBundle.leadTitle || topic)}</strong><br><span class="ai-source-sub">Verified via ${escapeHtml(serverBundle.leadSource || "Web")}${escapeHtml(readNote)}</span></div>
        <p>${escapeHtml(serverBundle.directAnswer)}</p>
        ${highlightHtml}
        <p class="ai-sources-label"><strong>Verified Sources:</strong></p>
        <div class="ai-link-row">${sourceButtons}</div>
      `,
      plainText: `${serverBundle.leadTitle || topic}: ${serverBundle.directAnswer}`,
      sources: sources.slice(0, 4)
    };
  }

  // 2. Static Browser Mode: Parallel Multi-Source Precision Search
  const tokens = tokenizeClientQuery(topic);
  const jobs = [queryWikipediaSource(topic)];
  if (intent === "howto" || intent === "comparison" || intent === "general" || intent === "webdev") {
    jobs.push(queryStackExchangeExcerpts(topic, "superuser"));
  }
  if (intent === "howto" || intent === "webdev" || intent === "opensource" || /\b(python|bash|powershell|sql|js|javascript|code|script|api|regex|git|docker|linux)\b/i.test(topic)) {
    jobs.push(queryStackExchangeExcerpts(topic, "stackoverflow"));
  }
  if (intent === "webdev" || intent === "definition" || /\b(http|dns|tls|ssl|ip|tcp|udp|html|css|js|web|cors|oauth|jwt|cookie)\b/i.test(topic)) {
    jobs.push(queryMdnSource(topic));
  }
  if (intent === "opensource") {
    jobs.push(queryGitHubSource(topic));
  }

  const settled = await Promise.allSettled(jobs);
  const candidates = [];
  settled.forEach((s) => {
    if (s.status === "fulfilled" && Array.isArray(s.value)) candidates.push(...s.value);
  });

  const seenUrls = new Set();
  const ranked = [];
  candidates.forEach((item) => {
    if (!item || !item.url || seenUrls.has(item.url)) return;
    seenUrls.add(item.url);
    ranked.push({ ...item, score: scoreClientSearchResult(item, normalized, topic, tokens, intent) });
  });

  ranked.sort((a, b) => b.score - a.score);
  const filtered = ranked.filter((r) => r.score >= 8);
  const finalResults = filtered.length ? filtered.slice(0, 4) : ranked.slice(0, 3);

  if (!finalResults.length) {
    return {
      html: `
        <p>I couldn't find a direct verified excerpt for <strong>${escapeHtml(topic)}</strong> right now. You can inspect live web results directly here:</p>
        <div class="ai-link-row">
          ${
            isCanadaTopic
              ? `<a href="https://www.canada.ca/en/sr/srb.html?q=${encodeURIComponent(topic)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn ai-link-primary">Search Canada.ca ↗</a>`
              : `<a href="${ddgUrl}" target="_blank" rel="noopener noreferrer" class="ai-link-btn ai-link-primary">Search Live Web ↗</a>`
          }
        </div>
      `,
      plainText: `No direct verified excerpt matched ${topic}. Provided a live web search link.`,
      sources: []
    };
  }

  const lead = finalResults[0];
  const sentences = (lead.snippet || "").match(/[^.!?]+[.!?]+/g);
  const conciseLead = sentences && sentences.length > 3 ? sentences.slice(0, 3).join(" ").trim() : lead.snippet;
  const second = finalResults.find(
    (r) => r.url !== lead.url && r.source !== lead.source && r.score >= 12 && r.snippet && r.snippet.length >= 50
  );
  const secondHtml = second
    ? `<ul><li><strong>${escapeHtml(second.source)}:</strong> ${escapeHtml(second.snippet.slice(0, 260))}${second.snippet.length > 260 ? "…" : ""}</li></ul>`
    : "";

  const sourceNames = [...new Set(finalResults.map((r) => r.source))].join(" · ");
  const sourceButtons = [
    ...finalResults.map(
      (r) =>
        `<a href="${escapeHtml(sanitizeUrl(r.url))}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">${escapeHtml(r.source)}: ${escapeHtml(r.title.slice(0, 30))}${r.title.length > 30 ? "…" : ""} ↗</a>`
    ),
    isCanadaTopic
      ? `<a href="https://www.canada.ca/en/sr/srb.html?q=${encodeURIComponent(topic)}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">Canada.ca ↗</a>`
      : `<a href="${ddgUrl}" target="_blank" rel="noopener noreferrer" class="ai-link-btn">More Results ↗</a>`
  ].join("");

  return {
    html: `
      <div class="ai-callout"><strong>${escapeHtml(lead.title)}</strong><br><span class="ai-source-sub">Verified across: ${escapeHtml(sourceNames)}</span></div>
      <p>${escapeHtml(conciseLead)}</p>
      ${secondHtml}
      <p class="ai-sources-label"><strong>Sources:</strong></p>
      <div class="ai-link-row">${sourceButtons}</div>
    `,
    plainText: `${lead.title}: ${conciseLead} (${finalResults.map((r) => `${r.source}: ${r.url}`).join("; ")})`,
    sources: finalResults
  };
}

export async function gatherLiveSourcesForFollowUp(userText) {
  const normalized = normalizeTypos(userText);
  const q = normalized.toLowerCase();

  // Skip external RAG for greetings, short conversational follow-ups, or strictly personal candidate queries
  if (
    isConversationalFollowUp(normalized) ||
    (/\b(jordan|reign|asiimwe|his\s+resume|his\s+email|his\s+phone|his\s+cert|his\s+project|your\s+name)\b/i.test(q) &&
      !/(search\s+online|look\s+up|latest|ircc|canada\.ca)/i.test(q))
  ) {
    return [];
  }

  const intent = classifyClientIntent(normalized);
  const topic =
    intent === "howto" || intent === "comparison"
      ? normalized.replace(/^(please\s+)?(search\s+online(\s+for)?|look\s+up|google)\s+/i, "").replace(/[?!.]+$/g, "").trim()
      : cleanSearchTopic(normalized) || normalized;

  if (!topic) return [];

  try {
    const serverBundle = await queryPythonDeepResearch(topic);
    if (serverBundle && Array.isArray(serverBundle.sources) && serverBundle.sources.length) {
      return serverBundle.sources.slice(0, 4).map((s) => ({ title: `${s.source}: ${s.title}`, url: s.url }));
    }
    const tokens = tokenizeClientQuery(topic);
    const jobs = [queryWikipediaSource(topic)];
    if (intent === "howto" || intent === "comparison") jobs.push(queryStackExchangeExcerpts(topic, "superuser"));
    if (intent === "webdev") jobs.push(queryMdnSource(topic));
    const settled = await Promise.allSettled(jobs);
    const candidates = [];
    settled.forEach((s) => {
      if (s.status === "fulfilled" && Array.isArray(s.value)) candidates.push(...s.value);
    });
    const ranked = candidates
      .map((item) => ({ ...item, score: scoreClientSearchResult(item, normalized, topic, tokens, intent) }))
      .filter((r) => r.score >= 12)
      .sort((a, b) => b.score - a.score);
    return ranked.slice(0, 3).map((r) => ({ title: `${r.source}: ${r.title}`, url: r.url }));
  } catch {
    return [];
  }
}

export function _resetBackoffForTests() {
  stackExchangeBackoffUntil.clear();
}
