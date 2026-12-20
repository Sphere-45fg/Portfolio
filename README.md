# Asiimwe Jordan Reign — IT Support Specialist Portfolio

> **Live Portfolio:** https://sphere-45fg.github.io/Portfolio/  
> **Target Roles:** IT Support Specialist · IT Help Desk Technician · Service Desk Analyst (`NOC 22221 · TEER 2`)  
> **Canadian Work Authorization:** LMIA-Exempt Francophone Mobility Program (`Code C16`) — English C1 Advanced & French B1 (`TCF Canada · NCLC 5 Speaking & Listening`)

---

## Key Features

- **Recruiter-First Landing Page (`index.html`)** — 7-second overview, interactive CLI summary console, searchable skills matrix, verified credentials (4 certification programs / 6 verified badges + transparent study roadmap), project case-study modals, and live PDF / genuine `.docx` resume exports.
- **Dedicated Francophone Mobility Employer Guide (`francophone-mobility.html`)** — Clear LMIA vs. Code `C16` breakdown, interactive 5-step employer checklist, copyable IRCC reference codes (`C16`, `22221`), privacy-enhanced Lite-YouTube briefing (`youtube-nocookie.com`), and official `canada.ca` links.
- **Claire — Modular Hiring Assistant (`js/claire/*`)** — ES-module AI consultant grounded on single-source `data/profile.json`, backed by a hardened Cloudflare Worker LLM proxy (`api/cloudflare-worker.js`) with graceful offline/static Web RAG fallback.
- **Hardened Python + SQLite Local Backend (`backend/server.py`)** — Zero-dependency Python 3 server featuring SQLite WAL mode, server-side `scrypt` + OTP MFA (`HttpOnly; SameSite=Strict` cookies + CSRF tokens), allowlist HTML sanitization, SSRF redirect & DNS-rebinding protection, and Employer Inbox + analytics.
- **Modernized Resume Studio (`resume-editor.html`)** — Selection/Range formatting (zero deprecated `execCommand`), snapshot Undo/Redo, custom TreeWalker Find & Replace, native `<dialog>` modals, unsaved draft recovery, dark mode, and genuine OpenXML `.docx` export.

---

## Architecture Overview

```mermaid
flowchart LR
  User["Recruiter / Hiring Manager"] --> Static["Static Portfolio (GitHub Pages / dist/)"]
  Static --> Profile["data/profile.json -> js/profile-data.js"]
  Static --> Claire["Claire ES Modules (js/claire/*)"]
  Claire --> Worker["Cloudflare Worker Proxy (api/cloudflare-worker.js)"]
  Worker --> Gemini["Gemini API (Allowlisted Model + Rate Limit)"]
  Owner["Owner (Local Dev)"] --> PyBackend["Python + SQLite Backend (backend/server.py)"]
  PyBackend --> SQLite[("SQLite WAL DB (Resume Versions, Inquiries, Sessions)")]
```

---

## Security & Engineering Highlights

- **Zero Client-Side Auth Theater:** No password hashes, EmailJS keys, or preview OTP fallbacks exist in frontend JavaScript. Resume Studio authenticates strictly server-side via `scrypt`, server-dispatched OTP (Resend/SMTP or localhost terminal only — never returned in HTTP JSON), account/IP lockouts, and `HttpOnly; SameSite=Strict` cookies + `X-CSRF-Token`.
- **Hardened Cloudflare Worker (`api/cloudflare-worker.js` + `api/wrangler.jsonc`):** Server-controlled `SYSTEM_PROMPT`, strict model allowlist, streaming 16 KB payload limit, turn/character caps, strict Origin enforcement, Cloudflare Rate Limiting binding + KV fallback, optional Turnstile verification, and structured logging without leaking upstream error details.
- **Defense-in-Depth XSS Protection:** Strict allowlist HTML sanitization on both client (`js/sanitizer.js`) and server (`backend/server.py`), URL protocol allowlisting, single-quote escaping, and strict Content Security Policy headers.
- **SSRF Redirect & DNS-Rebinding Protection:** Every HTTP redirect hop (max 3) is re-validated against global IPv4/IPv6 rules, standard ports (80/443), and no embedded credentials, with IP-pinned connections preventing TOCTOU DNS rebinding.
- **WCAG 2.1 AA & Performance:** Verified color contrast (`>= 4.5:1`), pre-paint theme initialization (`js/theme-init.js`, zero FOUC), `prefers-color-scheme` & `prefers-reduced-motion`, native `<dialog>` focus traps, WebP compressed images, explicit `width`/`height` on all `<img>` tags, and zero 404/405 console errors on static hosting.

---

## Quick Start (Local Development)

### 1. Run Static Sync, Lint, Build & Tests
```bash
npm run sync-data
npm run lint
npm test
npm run build
```

### 2. Run the Full-Stack Python + SQLite Dev Server
Copy `.env.example` to `.env` (never commit `.env`), then generate your `scrypt` owner password hash:
```bash
cp .env.example .env
python backend/server.py --hash-password
# Paste the resulting REIGN_ADMIN_PASSWORD_HASH=... line into .env
```

Start the server:
- **Windows (PowerShell):** `.\start-portfolio.ps1`
- **Linux / macOS / WSL:** `./start-portfolio.sh`

Visit `http://127.0.0.1:8000`.

---

## Project Structure

| Path | Purpose |
| --- | --- |
| `data/profile.json` | Single source of truth for candidate facts, certs, projects & experience |
| `index.html`, `francophone-mobility.html` | Public recruiter portfolio & C16 Employer Guide |
| `resume-editor.html`, `resume-editor.css`, `css/tokens.css` | Protected Resume Studio & shared lightweight design tokens |
| `js/claire/` | Modular ES-module hiring assistant (`config`, `glossary`, `search`, `llm`, `markdown`, `ui`, `main`) |
| `js/sanitizer.js`, `js/docx-exporter.js`, `js/backend-client.js` | Allowlist XSS sanitizer, genuine OpenXML `.docx` exporter & shared backend probe |
| `api/cloudflare-worker.js`, `api/wrangler.jsonc` | Hardened Cloudflare Worker LLM proxy & Wrangler configuration |
| `backend/server.py` | Hardened Python 3 stdlib + SQLite local backend |
| `projects/` | Fixed reference CLI scripts (`dns_resolver.py`, `nexora-health-check.sh`) |
| `tests/` | Automated Node (`test_frontend.mjs`) & Python (`test_backend.py`) security & unit tests |
| `.github/workflows/ci.yml` | GitHub Actions CI pipeline (lint, Ruff, unit tests, build & Gitleaks scan) |

---

## Documentation
- [HOW_TO_CUSTOMIZE.md](HOW_TO_CUSTOMIZE.md) — Updating profile data, photos, contact endpoints, and deploying
- [AI_API_SETUP.md](AI_API_SETUP.md) — Deploying the hardened Cloudflare Worker (`claire-portfolio-ai`)
