/**
 * Claire AI — Hardened Live LLM Proxy Client
 * - Sends ONLY bounded conversation turns + pageContext enum to the hardened
 *   Cloudflare Worker (or local Python /api/chat when configured).
 * - Never sends client-supplied systemPrompt or model overrides.
 * - Preserves cited URLs inside assistant turns so multi-turn memory retains sources.
 */

import { gatherLiveSourcesForFollowUp } from "./search.js";

export async function resolveLiveEndpoints(cfg) {
  const endpoints = [];
  const proxyUrl = String((cfg.aiCfg && cfg.aiCfg.proxyUrl) || "").trim();
  if (proxyUrl) {
    endpoints.push({ url: proxyUrl, label: "Cloudflare Worker" });
  }

  if (typeof window !== "undefined" && window.PortfolioBackend) {
    const info = await window.PortfolioBackend.detect();
    if (info.available && info.llmConfigured) {
      endpoints.push({
        url: `${window.PortfolioBackend.getApiBase()}/api/chat`,
        label: "Local Server LLM"
      });
    }
  }

  return endpoints;
}

export async function resolveLiveEndpoint(cfg) {
  const list = await resolveLiveEndpoints(cfg);
  return list.length ? { live: true, url: list[0].url } : { live: false, url: "" };
}

export async function callLiveLLM(conversationTurns, cfg) {
  const endpoints = await resolveLiveEndpoints(cfg);
  if (!endpoints.length) throw new Error("LLM_NOT_CONFIGURED");

  const maxTurns = Math.min(12, Number((cfg.aiCfg && cfg.aiCfg.maxHistoryTurns) || 12));
  const recentTurns = conversationTurns.slice(-maxTurns).map((t) => ({
    role: t.role === "assistant" ? "assistant" : "user",
    content: String(t.content || "").slice(0, 1200)
  }));

  const lastUserTurn = [...recentTurns].reverse().find((t) => t.role === "user");
  const webSourcesPromise = lastUserTurn
    ? gatherLiveSourcesForFollowUp(lastUserTurn.content)
    : Promise.resolve([]);

  let lastError = new Error("LLM_UNREACHABLE");
  for (const ep of endpoints) {
    try {
      const activeLang =
        typeof window !== "undefined" &&
        window.PortfolioI18n &&
        window.PortfolioI18n.getLanguage() === "fr"
          ? "fr"
          : "en";
      const res = await fetch(ep.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: recentTurns,
          pageContext: cfg.pageContext,
          lang: activeLang
        })
      });

      if (!res.ok) {
        lastError = new Error(`${ep.label} HTTP ${res.status}`);
        continue;
      }

      const data = await res.json();
      const reply = String(data.reply || data.text || "").trim();
      if (!reply) {
        lastError = new Error(`${ep.label} returned empty reply`);
        continue;
      }

      const extraSources = await webSourcesPromise;
      const mergedSources = [
        ...(Array.isArray(data.sources) ? data.sources : []),
        ...extraSources
      ];

      return { reply, sources: mergedSources, endpointLabel: ep.label };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError;
}
