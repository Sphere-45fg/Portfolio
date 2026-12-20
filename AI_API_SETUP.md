# Deploying Claire's Hardened AI Proxy (Cloudflare Workers + Gemini)

Claire (`js/claire/*`) connects to a **hardened Cloudflare Worker proxy** (`api/cloudflare-worker.js`) so your LLM API key stays 100% private on Cloudflare's edge and **cannot be abused as an open proxy**.

When offline or when no proxy is deployed, Claire automatically falls back to her built-in grounded knowledge engine + live multi-source web search.

---

## Security & Reliability Controls Built Into `api/cloudflare-worker.js`

- **Automatic Gemini → Cloudflare Workers AI Failover:** If Google Gemini hits a free-tier `429` quota limit, the Worker automatically fails over to the bound **Cloudflare Workers AI** model (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`, 10,000 free neurons/day — zero external API key needed!) so Claire stays smart and live.
- **Server-Side System Prompt:** Claire's persona and verified candidate facts live inside `api/cloudflare-worker.js` — client-supplied `systemPrompt` fields are ignored.
- **Strict Model Allowlist:** Client-supplied `model` overrides are ignored; only server-allowlisted models (`gemini-3.5-flash-lite` by default) are called.
- **Streaming 16 KB Payload Limit + Turn Caps:** Rejects payloads over `16 KB` (`HTTP 413`), caps history at `12` turns, and caps each message at `1,200` characters.
- **Origin Enforcement:** Rejects requests with missing or mismatched `Origin` headers in production (`ALLOW_LOCAL_DEV="false"`).
- **Rate Limiting & Optional Turnstile:** Supports Cloudflare's native `RATE_LIMITER` binding (configured in `api/wrangler.jsonc` at 20 req / 60s per IP), optional `RATE_LIMIT_KV` fallback (20 req / 10 min), and optional `TURNSTILE_SECRET_KEY` bot verification.
- **Safe Error Handling & Observability:** Logs structured JSON errors server-side via Workers Logs & Traces (`observability.enabled` + `observability.traces.enabled`) and never leaks upstream provider error details to browsers.

---

## Deploy with Wrangler (Recommended)

1. **Create a Free Gemini API Key** at Google AI Studio (`https://aistudio.google.com/apikey`) and configure a strict daily quota / spending cap in Google Cloud.
2. **Deploy using `api/wrangler.jsonc`:**
   ```bash
   cd api
   npx wrangler deploy
   npx wrangler secret put GEMINI_API_KEY
   ```
   *(Optional: also set `npx wrangler secret put TURNSTILE_SECRET_KEY` if enabling Cloudflare Turnstile.)*
3. **Verify the Worker URL in `js/profile-config.js`:**
   ```js
   ai: {
     proxyUrl: "https://claire-portfolio-ai.<your-subdomain>.workers.dev",
     maxHistoryTurns: 12,
     turnstileSiteKey: ""
   }
   ```

---

## Local Development With `backend/server.py`

You can also run Claire's LLM proxy locally through `backend/server.py` (`/api/chat`) without deploying a Worker:
1. Copy `.env.example` to `.env` (never commit `.env`).
2. Add `GEMINI_API_KEY=...` (default model: `gemini-3.5-flash-lite`) or `OPENAI_API_KEY=...` (`gpt-4o-mini` / `llama-3.3-70b-versatile`).
3. Clear `ai.proxyUrl: ""` in `js/profile-config.js` while testing locally and start `./start-portfolio.ps1` (or `./start-portfolio.sh`).

> **Important:** Never put an API key directly inside `js/profile-config.js` or commit `.env` to Git.
