# Full-Stack Code Review & Engineering Audit

**Project:** Asiimwe Jordan Reign — IT Support Specialist Portfolio Website  
**Audit Perspective:** Principal / Staff Full-Stack Software Engineer & Technical Hiring Manager  
**Audit Date:** 2026-12-19  
**Scope:** Entire codebase (`index.html`, `francophone-mobility.html`, `resume-editor.html`, `styles.css`, `resume-editor.css`, `script.js`, `js/*`, `backend/server.py`, `api/cloudflare-worker.js`, assets, manifests, launchers, docs, and Git state)

---

## 1. Executive Summary

This portfolio has **strong product vision and unusually high ambition** for an entry-level IT Support site: a recruiter-tailored landing page, a genuinely persuasive Francophone Mobility (Code C16) employer guide, live verified credentials, a custom full-stack Python + SQLite backend, an MS Word–style Resume Studio, and a live Gemini-powered AI assistant (Claire) with RAG grounding.

**However, from a senior full-stack software engineering perspective, the codebase suffers from classic "rapid feature accumulation without architecture or security hardening" debt.** It currently has **critical authentication/MFA flaws**, **an open, abuseable Cloudflare AI proxy**, **an SSRF redirect bypass**, **stored XSS sinks**, **broken/conflicting claims in its real project screenshots**, **publicly visible "Template" placeholders**, **massive dead CSS and orphaned image assets**, and **an accidental `git init` on the parent Desktop directory**.

If a sharp senior engineer, security lead, or hiring manager opens DevTools, reads your GitHub repo, or inspects your project screenshots right now, several issues in this document will **actively hurt** your credibility—especially since you are also showcasing cybersecurity credentials (Google Cybersecurity, Fortinet NSE 1–3, TryHackMe, HTB). Fixing the **P0 and P1 items** in this report will elevate this from "impressive feature dump" to **genuinely production-grade engineering work**.

### Scorecard

| Dimension | Score | Honest Verdict |
| --- | :---: | --- |
| **Product Vision & Recruiter IA** | **8.5 / 10** | Clear 7-second hero, strong C16 employer framing, scannable sections. |
| **Visual Design (Desktop Light/Dark)** | **7.5 / 10** | Clean editorial-technical aesthetic; marred by template badges and dark-mode gaps in the editor. |
| **Security & Auth / MFA** | **2.5 / 10** | **Critical failure.** Client-side MFA is pure theater; server-side MFA leaks the OTP in JSON; SSRF redirect bypass; stored XSS sinks. |
| **Cloudflare Worker / AI Proxy** | **3.5 / 10** | **High abuse risk.** Accepts client-supplied `systemPrompt` and `model`; CORS is not auth; zero rate limiting or turnstile. |
| **Backend Engineering (`server.py`)** | **4.5 / 10** | Works as a demo, but leaks SQLite connections, lacks WAL/indexes/validation/security headers, and has unhandled 500 crashes. |
| **Frontend Architecture & Maintainability** | **4.0 / 10** | 2,083-line monolithic `ai-consultant.js`, 4,887-line `styles.css` with ~360 dead lines, zero build/lint/test tooling, deprecated DOM APIs. |
| **Technical Credibility of Project Evidence** | **5.0 / 10** | Real screenshots contradict code/math claims (`15%` RAM vs `3.2/3.8 GiB`, `ps` at `300%`, file named `import socket.py`). |
| **Performance & Asset Hygiene** | **5.0 / 10** | 935 KB of orphaned JPGs, 981 KB of unoptimized template JPGs, 107 KB unminified JS, 93 KB unminified CSS, missing `width`/`height` (CLS). |
| **Accessibility (WCAG 2.1 AA)** | **6.0 / 10** | Good `alt` text and skip links, but fails contrast in two spots, lacks modal focus traps, `prefers-reduced-motion`, and keyboard polish. |
| **SEO, PWA & Production Readiness** | **4.0 / 10** | Missing `canonical`, `og:image`, `twitter:card`, favicon, JSON-LD, PWA icons; `robots.txt` exposes `/resume-editor.html`; Desktop-level `.git`. |
| **Overall Engineering Maturity** | **5.0 / 10** | **Strong prototype / portfolio pitch; NOT yet hardened or cleanly engineered.** |

---

## 2. What You Got Right (Keep These)

Before tearing everything apart, these decisions are genuinely solid:
- **Employer-centric Information Architecture:** Leading with target role, proof strip (`250+` tickets, certs, bilingual EN/FR), and a clear Francophone Mobility (`C16`) callout immediately answers a Canadian recruiter's first three questions.
- **Dedicated C16 Employer Page (`francophone-mobility.html`):** Well-structured LMIA vs. C16 comparison, NOC `22221` copy buttons, interactive 5-step checklist, embedded YouTube briefing, official `canada.ca` links, and a respectful personal appeal.
- **Zero-dependency local brand SVGs (`assets/logos/`):** All 21 SVG logos are local, lightweight (327–761 bytes each), and load reliably without hotlink rot.
- **Graceful Static Fallback:** Designing the site to work on GitHub Pages while optionally unlocking SQLite features locally is a thoughtful idea—even though its implementation needs cleanup (see P1-1).
- **Live AI Proxy Architecture:** Keeping `GEMINI_API_KEY` off the frontend via Cloudflare Workers + client-side Web RAG fallback for free-tier `429` resilience is the right instinct.
- **Zero Missing `alt` Attributes or `noopener` Gaps:** All 63 `<img>` tags across the HTML files include `alt` attributes, and every `target="_blank"` link has `rel="noopener noreferrer"`. No duplicate HTML IDs or heading-level skips exist.

---

## 3. Critical / P0 Findings (Fix Immediately)

These are **severe security, integrity, repository, or hiring-credibility defects**. Fix them before sending this link to security-savvy hiring managers or leaving the Worker running unattended.

### P0-1: "MFA" Is Security Theater on Static Hosting & Completely Bypassed on the Backend
- **Files:** `js/resume-auth.js` (L18–20, L138, L268–271, L544), `backend/server.py` (L53–55, L1000–1021)
- **What's wrong:**
  1. **Backend leaks the OTP to the attacker:** `POST /api/auth/request-otp` returns the plaintext 6-digit code straight back in the HTTP response body (`"otpForEmailJs": otp_code`, `server.py:1019`). Anyone who knows the password gets the OTP directly from DevTools / `curl` **without ever accessing `kimsoft132@gmail.com`**. That defeats the entire purpose of MFA.
  2. **Hardcoded public password hash (weak single-pass SHA-256):** Both `js/resume-auth.js:18–20` and `backend/server.py:53–55` ship the exact same static salt (`"ajr-portfolio-salt-v1::"`) and unsalted/single-round SHA-256 digest (`7669ab21dd1896...`). A fast GPU or even a CPU dictionary script can brute-force a human password against single-pass SHA-256 in seconds.
  3. **Trivial DevTools bypass on GitHub Pages:** On static hosting, `js/resume-auth.js:153–161` trusts `localStorage.getItem("ajr-reign-mfa-session-v1")`. Any visitor can run one line in the browser console:
     ```js
     localStorage.setItem("ajr-reign-mfa-session-v1", JSON.stringify({
       email: "kimsoft132@gmail.com",
       authenticated: true,
       expiresAt: Date.now() + 86400000
     }));
     location.href = "resume-editor.html";
     ```
     and walk straight into the Resume Studio.
  4. **Local Preview OTP leak in production code:** `js/resume-auth.js:445–454` displays the generated OTP code directly on screen whenever `emailjs` or `otpProxyUrl` fails to be configured. That fallback code path should not even exist in production builds.
  5. **Browser-side EmailJS allows email bombing / spoofing:** Calling `https://api.emailjs.com/api/v1.0/email/send` from the browser with a public key (`js/profile-config.js:139–143`) lets anyone copy your `service_id`, `template_id`, and `user_id` to spam your inbox and exhaust your 200-email/month quota.
  6. **Misleading security claims:** Because Claire and the UI tell employers the site is *"locked behind 3-stage MFA"*, a cybersecurity hiring manager who inspects `js/resume-auth.js` will immediately judge this as **misrepresented security posture**.
- **Fix:**
  - **On GitHub Pages:** Remove fake client-side "authentication" completely from the public repo OR move auth **strictly server-side** (e.g., Cloudflare Access / Zero Trust, GitHub OAuth, or a Worker/Python backend using **Argon2id** or **`scrypt`/`pbkdf2_hmac`** with server-only env secrets + `HttpOnly; Secure; SameSite=Strict` cookies).
  - **In `backend/server.py`:** Never return `otp_code` in JSON. Dispatch the OTP email **from the server** (SMTP / Resend / Mailgun / Cloudflare Email Sending). Delete `DEFAULT_PASSWORD_HASH` from source and require `REIGN_ADMIN_PASSWORD_HASH` via `.env`. Generate OTPs using `secrets.randbelow`, lock out after 5 attempts per account + IP cooldown, and store sessions server-side with revocation.
  - **For Resume Editing on a Static Site:** Honestly, the cleanest full-stack pattern for a public GitHub Pages portfolio is **editing a Markdown/JSON resume in Git (or a CMS like Decap/Keystatic behind GitHub OAuth)** with an automated GitHub Action that builds a clean, ATS-perfect PDF on every commit.

---

### P0-2: Open, Abuseable Cloudflare Worker LLM Proxy
- **File:** `api/cloudflare-worker.js` (L20–32, L52–190)
- **What's wrong:**
  1. **Anyone can hijack your Gemini quota as their own free API:** `systemPrompt` (`L53`) and `model` (`L100`, `L164`) are accepted directly from the client JSON body. An attacker can ignore CORS (CORS only constrains *browsers*, not `curl` or Python scripts) and send arbitrary prompts, arbitrary `systemPrompt`s (jailbreaking Claire or using it as a coding assistant), and select expensive models.
  2. **Zero rate limiting or abuse protection:** No IP rate limit, no Cloudflare Turnstile verification, no daily token cap, no per-IP request cap, and no request-size limit (`request.json()` parses arbitrarily huge payloads).
  3. **Origin allowlist is weak / spoofing-trivial:** `ALLOWED_ORIGIN` defaults to `https://sphere-45fg.github.io`, and line 26 allows `origin === ""` AND any `localhost` / `127.0.0.1` origin. Any script omits `Origin` and sails right through.
  4. **Prompt injection + arbitrary model selection:** `body.model` only strips non-alphanumerics—it lets a caller try arbitrary Gemini models including costlier/pro models if enabled on the key.
  5. **Minor URL typo:** Worker hostname is `claire-portifolio-ai.kimsoft132.workers.dev` (*"portifolio"* instead of *"portfolio"*).
- **Fix:**
  1. **Move Claire's system prompt and verified candidate facts into `cloudflare-worker.js` itself** (server-side constant), and **stop accepting `systemPrompt` or `model` from the client**.
  2. Hardcode an **allowlist** of approved models (`const ALLOWED_MODELS = new Set(["gemini-3.5-flash-lite"])`).
  3. Cap body size (e.g. `<= 16 KB`), conversation turns (`<= 12`), and per-message length (`<= 1200 chars`).
  4. Add **Cloudflare Rate Limiting binding** (or KV/Durable Object counter, e.g., 20 messages / 10 min per IP) and optionally **Cloudflare Turnstile** invisible bot protection.
  5. Set a hard **Google Cloud / AI Studio quota/budget cap** on the API key and restrict the key appropriately.
  6. Stop sending raw upstream Gemini error payloads (`detail: errText.slice(0, 300)`) back to clients—log server-side and return a generic error message.
  7. Rename the Worker to `claire-portfolio-ai` when convenient.

---

### P0-3: SSRF Bypass via HTTP Redirects & DNS Rebinding in `backend/server.py`
- **File:** `backend/server.py` (L219–261, L621–626, L865–877)
- **What's wrong:**
  `is_safe_public_url()` resolves the hostname and checks `ip.is_private` / `is_loopback` / `is_link_local` — **good start, but incomplete**:
  1. **HTTP redirect bypass:** `urllib.request.urlopen()` **automatically follows `301`/`302`/`303`/`307`/`308` redirects** without re-validating the redirect target! An attacker can point `/api/fetch-page?url=https://attacker.tld/redir` to a server returning `302 Location: http://169.254.169.254/latest/meta-data/` or `http://127.0.0.1:8000/api/inquiries` (if authenticated or local admin services).
  2. **DNS rebinding (TOCTOU):** `socket.getaddrinfo()` runs once in `is_safe_public_url()`, and `urllib` resolves DNS **a second time** during connection.
  3. **Missing IPv6 / decimal / octal / `0.0.0.0` edge checks:** Also verify `ip.is_unspecified`, reject non-standard ports (allow only `80`/`443`), and reject URLs containing embedded userinfo (`http://user:pass@host`).
- **Fix:** Implement a custom `urllib.request.HTTPRedirectHandler` that re-runs `is_safe_public_url()` on every hop (max 3 hops), restrict ports to `{80, 443}`, reject `ip.is_unspecified` and `parsed.username`/`parsed.password`, and ideally pin the validated IP or use a dedicated hardened HTTP library (`httpx` / `ssrf-protect`).

---

### P0-4: Stored & Reflected XSS Sinks Across Resume Viewer, Resume Studio, and `script.js`
- **Files:** `script.js` (L292–300, L903), `js/resume-editor.js` (L157, L294, L457–468), `js/resume-store.js` (L286, L291–317), `backend/server.py` (L916–964), `js/ai-consultant.js` (L1083–1115)
- **What's wrong:**
  1. **Unauthenticated seed → Stored XSS:** `POST /api/resume/seed` (`backend/server.py:916`) accepts arbitrary raw HTML without auth if the DB is empty. That HTML is later injected directly via `dlPreview.innerHTML = current.html` (`script.js:903`), `canvas.innerHTML = current.html` (`js/resume-editor.js:157`), and `frameDoc.write(buildStandaloneHtml(v))` (`js/resume-store.js:308`). Any `<img src=x onerror=...>` or `<script>` executes in every visitor's browser!
  2. **Same-origin `javascript:` URLs in Resume Studio:** `btn-insert-link` (`js/resume-editor.js:293–295`) passes raw `prompt()` input straight into `document.execCommand("createLink", false, url.trim())` with zero protocol allowlist. Clicking the exported link executes JS.
  3. **No HTML sanitizer anywhere in the Resume pipeline:** Even when Reign pastes formatted text from a website or Word into `contenteditable`, pasted `<script>`, inline `on*` handlers, `<iframe>`, `<style>` overrides, or tracking pixels are saved straight to SQLite and served to every employer.
  4. **Unescaped config interpolation in `script.js`:** `hydrateFromConfig()` (`script.js:292–300`, `L312–316`) builds `<a href="${item.url}">...${item.label}</a>` via `innerHTML` without escaping. (Low risk since config is static, still bad hygiene.)
  5. **Subtle Markdown/URL bugs in `js/ai-consultant.js:1083–1115`:** `escapeHtml()` omits single quotes (`'`), and `formatInlineMarkdown()` runs `**bold**` / `*italic*` *after* creating `<a href="...">` tags—meaning any URL containing `*` or `_` can corrupt attributes, and malformed nested markdown can produce broken HTML.
  6. **Missing `encodeURIComponent` on `mailto:` recipient in `resume-editor.js:468`:** `href="mailto:${escapeHtml(m.email)}?..."` escapes HTML entities instead of URL-encoding email parameters.
- **Fix:**
  - Sanitize all resume HTML on **both save and render** using a strict allowlist sanitizer (e.g., **DOMPurify** on the frontend and **`nh3` / `bleach`** on Python, allowing only `h1,h2,h3,p,br,hr,ul,ol,li,strong,em,u,s,sup,sub,a[href],table,thead,tbody,tr,th,td,span` and only `http/https/mailto` links).
  - Require authentication or remove runtime `/api/resume/seed` (seed from a static server-side file inside `init_db()` instead!).
  - Validate URLs in `createLink` against `/^(https?:\/\/|mailto:)/i`.
  - Add a strict `Content-Security-Policy` header in `backend/server.py` (and a `<meta http-equiv="Content-Security-Policy">` on GitHub Pages) to block unexpected inline scripts and untrusted origins.

---

### P0-5: Accidental `git init` on the Entire Desktop Directory (No Repo Inside Project!)
- **Observed via `git status`:** Running `git status` inside `c:\Users\Reign\Desktop\Portfolio-website` resolves up to `c:\Users\Reign\Desktop\.git` — tracking personal Desktop files (`EM/` music, `Docs/`, `notes/`, `phy_notes/`, `.lnk` shortcuts, `.zip` archives) and showing `Portfolio-website/` simply as untracked `./`!
- **Why this is dangerous:** One stray `git add -A && git push` could leak personal documents, media, or `.env` files to a public GitHub repository, AND it means this project itself currently has **no local commit history, no branching, no diff tracking, and no rollback safety net**.
- **Fix:**
  1. **Immediately inspect and remove** the stray `c:\Users\Reign\Desktop\.git` (ONLY after confirming you didn't intentionally put a remote/backups there!).
  2. Run `git init` inside `c:\Users\Reign\Desktop\Portfolio-website`, verify `.gitignore` excludes `.env`, `backend/portfolio.db*`, `backend/__pycache__/`, and `*.pyc`, and commit a clean baseline.

---

### P0-6: Real Project Screenshots Actively Contradict Your Resume & Show Bugs
As a hiring manager reviewing an IT Support / Linux / Python candidate, **your real screenshots are your strongest proof—or your biggest liability.** Two bugs jump right off the screen in your current real images:

1. **`assets/images/project-linux-monitor-real.png` (Nexora System Health Checker):**
   - Displays **`Memory Usage : 15% [OK]`** literally 3 lines above **`Memory : 3.2Gi / 3.8Gi`**! `3.2 / 3.8` is **84.2%**, NOT 15% (your Bash script is almost certainly dividing `available` or confusing `free -h` columns, or rounding wrong!).
   - Displays **`Highest CPU Usage : ps (PID 14730, 300%)`** — classic self-measurement bug where `ps` catches its own transient spike!
   - Displays **`CPU Usage : 0% [OK]`** right next to Load Average `0.28 0.83 0.70` and `ps` at `300%` — contradictory telemetry.
   - A Linux/DevOps reviewer will spot that math error in under 3 seconds.

2. **`assets/images/project-dns-resolver-real.png` (Python DNS Resolver):**
   - The filename shown in the VS Code terminal is literally **`import socket.py`** — a red flag that signals beginner copy-paste naming (should be `dns_resolver.py`, inside a clean project folder, not `...\Microsoft VS Code>`!).
   - The code uses **`socket.gethostbyname(hostname)`**, which only returns **one single IPv4 address**—yet both your portfolio card (`index.html:818`), case study modal (`script.js:84–88`), and baseline resume (`js/resume-store.js:62–63`) explicitly claim **"multi-address retrieval"** and **"duplicate IP filtering"** (which require `socket.getaddrinfo()`, not `gethostbyname()`!).
   - The bottom half of the screenshot shows an empty second prompt waiting for input, and reveals your local Windows path.

- **Fix:**
  1. Fix the memory calculation and filter out `ps` itself (or read `/proc/stat` / `top -bn2`) in your `System-Health-Checker` repo, then take a fresh clean screenshot.
  2. Rename `import socket.py` → `dns_resolver.py`, actually implement `socket.getaddrinfo()` with duplicate IP deduplication + `try/except` error demo (showing both a valid lookup AND an `NXDOMAIN` graceful error!), run it from the repo folder, and replace the screenshot.
  3. **Honesty rule:** Never let portfolio copy claim a feature the visible screenshot clearly doesn't implement.

---

### P0-7: Unfinished "Template" Placeholders Visible to Live Recruiters
- **Files:** `js/profile-config.js` (L12, L17, L24, L67–76), `index.html` (L248, L694, L714, L747, L791, L1434), `js/resume-store.js` (L20)
- **What recruiters literally see right now:**
  - **`Screenshot Template`** badges on Project 1 and Project 2 (`showTemplateBadges: true`).
  - **`Repo Link Template`** buttons on Project 1 and Project 2 (clicking pops a toast telling the recruiter *"Add this project's GitHub URL in js/profile-config.js"*!).
  - **`Add in js/profile-config.js (Template)`** rendered literally as your **Phone Number** in the Contact section (`index.html:1434`).
  - **`Toronto, Ontario | Phone number : | kimsoft132@gmail.com`** rendered literally in the downloadable/viewable Resume (`js/resume-store.js:20`).
  - Generic silhouette **`profile-placeholder.svg`** instead of a real headshot (`profile-photo.jpg` does not exist).
- **Why this hurts:** To a recruiter, seeing raw config filenames (`js/profile-config.js`) and `"Template"` badges makes the portfolio look unfinished and copy-pasted from a starter kit.
- **Fix:**
  - Either add your phone number OR **hide the Phone row completely** when `contact.phone` is empty (never show a developer instruction!).
  - Remove `"Phone number :"` from `ORIGINAL_RESUME_HTML` until you add a real number.
  - Set `showTemplateBadges: false` or replace Project 1 & 2 images with real lab screenshots (e.g., anonymized Active Directory Users & Computers, PowerShell output, ServiceNow ticket view).
  - If a project has no GitHub repo (e.g., simulated tickets), replace `"Repo Link Template"` with `"View Sample Ticket"` or omit the button entirely—never ship a dead button to an employer.
  - Add a clean, well-lit headshot at `assets/images/profile-photo.jpg` (compressed to WebP/JPEG < 80 KB).

---

## 4. High-Priority / P1 Findings (Architecture, Reliability & Code Quality)

### P1-1: Guaranteed Red `404` / `405` Console Errors on GitHub Pages
- **Files:** `js/ai-consultant.js` (L532–539, L854–863), `js/resume-store.js` (L362–371, L374–423), `js/resume-auth.js` (L509–534), `script.js` (L701–715, L862–875)
- **What's wrong:** Checking `window.location.protocol !== "file:"` treats **GitHub Pages (`https://sphere-45fg.github.io`)** as if a Python backend exists! On the live public site, every visitor silently triggers:
  1. `GET /api/health` in `js/ai-consultant.js` → **`404 Not Found`**
  2. `GET /api/health` *again* in `js/resume-store.js` → **`404 Not Found`**
  3. `GET /api/research?q=...` on **every single Claire chat message** → **`404 Not Found`**
  4. `POST /api/analytics` on C16 page load, resume view, PDF, DOC → **`405 Method Not Allowed`**
  5. `POST /api/inquiries` on every Contact form submit → **`405 Method Not Allowed`**
- **Fix:** Add an explicit `backendUrl` / `enableLocalBackend: false` flag in `js/profile-config.js` (auto-enabled only on `127.0.0.1` / `localhost` or when explicitly configured). Share **one single cached `window.__BACKEND_PROMISE__`** across all scripts so `/api/health` is checked at most once (zero times on GitHub Pages!).

### P1-2: `backend/server.py` Production & Reliability Flaws
- **File:** `backend/server.py`
  1. **SQLite connection leaks (`L99–102`):** `with db_connect() as conn:` in Python's `sqlite3` **commits/rolls back transactions, it does NOT close the connection!** Under `ThreadingHTTPServer`, connections linger until GC and cause file-locking pressure on Windows. Use `contextlib.closing(sqlite3.connect(...))` or a proper wrapper.
  2. **No WAL mode, foreign keys, busy timeout tuning, or indexes:** Add `PRAGMA journal_mode=WAL;`, `PRAGMA busy_timeout=5000;`, and indexes on `resume_versions(is_active, version_number)`, `auth_otps(email, used)`, `auth_sessions(expires_at)`, and `analytics_events(event_type)`.
  3. **No cleanup of expired OTPs/sessions:** `auth_otps` and `auth_sessions` grow forever unless a row happens to be queried after expiry.
  4. **Unhandled 500 crashes on malformed input:**
     - `int(target_idx)` (`L985`) crashes with `ValueError` if a client sends `{"targetIndex": "abc"}`.
     - `int(self.headers.get("Content-Length", "0"))` (`L798`) crashes if header is invalid.
     - `float(payload.get("temperature", 0.4))` (`L673`) crashes on `"hot"` or accepts `NaN`.
  5. **Silent truncation at 2 MB:** `read_json_body()` returns `{}` instead of HTTP `413 Payload Too Large` when `length > 2_000_000` (`L799–800`).
  6. **Missing `429` fallback in Python `/api/chat` (`L703–725`):** Unlike `api/cloudflare-worker.js`, `server.py` still forces `body["tools"] = [{"google_search": {}}]` unconditionally on Gemini with **no `429` fallback** — so free-tier Gemini keys fail with `502` on local Python!
  7. **Static file path blocker edge cases (`L806–814`):** `is_blocked_static_path()` does not normalize Windows backslashes (`\` → `/`), does not block `/.env.example` vs `.db-wal`/`.db-shm` SQLite sidecar files, and does not block `start-portfolio.ps1`/`.sh` or dotfiles generically (`norm.startswith("/.")`). Also `SimpleHTTPRequestHandler` enables **directory listings** by default!
  8. **No `server.py` security headers:** Missing `Content-Security-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, and `Cache-Control` tuning for static assets vs HTML.
  9. **Missing `GET` / `POST` rate limiting & spam protection:** `/api/inquiries`, `/api/analytics`, `/api/research`, `/api/fetch-page`, and `/api/chat` have zero rate limits, zero email format validation, and zero honeypot field.
  10. **Duplicated backend logic / config drift:** Model defaults (`gemini-3.5-flash-lite`), `AUTHORIZED_EMAIL`, `PASSWORD_SALT`, and `DEFAULT_PASSWORD_HASH` are duplicated across `backend/server.py`, `js/resume-auth.js`, `js/profile-config.js`, `js/ai-consultant.js`, and `api/cloudflare-worker.js`.
  11. **Use stdlib only wisely—or upgrade for real deployment:** `http.server.ThreadingHTTPServer` is explicitly **not recommended for production** in Python's own docs. Fine for localhost demos; for real hosting, migrate to **FastAPI + Uvicorn** (or **Cloudflare Workers + D1 + Turnstile**) behind TLS.
  12. **Fragile regex HTML parsing:** `server_web_search()` (`L466–503`) and `extract_readable_page()` (`L263–285`) scrape DuckDuckGo HTML and arbitrary websites with regexes, which break silently on minor markup changes and skip nested tags.

### P1-3: Monolithic 2,083-Line `js/ai-consultant.js` & Subtle AI/RAG Bugs
- **File:** `js/ai-consultant.js` (2,083 lines, **106.6 KB unminified!**)
- **What's wrong:**
  1. **Zero separation of concerns:** One IIFE combines hardcoded candidate facts, a 30+ entry glossary, typo normalizer, intent classifier, 4 search API clients, scoring engine, RAG builder, LLM proxy client, Markdown parser, HTML template strings, DOM event wiring, and `sessionStorage` persistence.
  2. **Single source of truth violated:** Candidate facts (certs, projects, dates, courses, C16 rules) are hardcoded separately in: `index.html`, `francophone-mobility.html`, `js/profile-config.js`, `js/resume-store.js`, `script.js` (`PROJECT_DETAILS` + `TERMINAL_COMMANDS`), and `js/ai-consultant.js` (`SITE_GLOSSARY` + `SKILL_EVIDENCE` + `buildSystemPrompt()` + 15 response templates). Updating **one** certification or date requires editing **5–6 files**!
  3. **Live LLM ignores `html` richness and loses URLs across turns:** `sendUserMessage()` stores `plainText` from Claire's replies and feeds only `plainText` back to Gemini, dropping links she cited in earlier turns.
  4. **Unnecessary RAG latency on every message:** `gatherLiveWebContextForLLM()` fires parallel Wikipedia / Stack Exchange / MDN HTTP requests (up to 4.5s timeout!) on **virtually every question**—even simple follow-ups like *"tell me more"* or *"give me a bullet summary"* or *"rephrase that shorter"*—adding noticeable delay and sometimes injecting totally irrelevant search results (e.g., querying Wikipedia for `"tell me more"` or `"rephrase shorter"`!).
  5. **Hardcoded `CERT_LINKS` fallbacks bypass `profile-config.js` edits** (e.g., `nse1`–`nse3` at `L46–48` ignore `certCfg["fortinet-nse"].verifyLinks`!).
  6. **Stack Exchange anonymous quota risk:** Unauthenticated calls to `api.stackexchange.com` share a strict **300 req/day/IP** cap and require respecting `backoff` fields, which the code ignores.
  7. **Dead code left behind:** `RESUME_PDF` (`L36`) is never read; `data-ai-search` click handler (`L1929–1936`) has no buttons left emitting it.

### P1-4: Resume Studio Relies on Deprecated / Non-Standard Browser APIs & Poor UX
- **Files:** `js/resume-editor.js`, `resume-editor.css`, `resume-editor.html`
- **What's wrong:**
  1. **`document.execCommand()` (`L245`):** Officially **deprecated** in the HTML specification; behaves inconsistently across Chrome, Safari, and Firefox (produces messy `<font size="3">` tags, broken nested lists, unpredictable undo stacks).
  2. **`window.find()` (`L338`):** **Non-standard**, unsupported/inconsistent across browsers.
  3. **Native `prompt()` and `confirm()` dialogs (6 calls: `L165, L191, L293, L302, L415, L525`):** Block the main thread, break mobile/keyboard UX, ignore your design system, and feel amateurish next to the custom Word UI.
  4. **Sticky ribbon overlap bug (`resume-editor.css:235`):** `.word-ribbon { position: sticky; top: 59px; }` hardcodes `59px`. On any screen between `769px` and ~`1280px`, `.word-topbar` wraps onto two lines (height ~`102px`), causing the ribbon to **clip behind the topbar**!
  5. **Version numbering race/drift between localStorage & SQLite:** `saveCurrentEdits()` calls `ResumeStore.saveNewVersion()` locally *and then* `pushNewVersionToBackend()` (`L177–178`), showing two different version numbers if localStorage and SQLite were out of sync. Also, **`localStorage` cap (~5 MB)** can silently fail to persist after dozens of edits (`persistState()` returns `false`, which callers ignore!).
  6. **Fragile `beforeunload` & Find/Replace:** `btn-replace-all` (`L342–363`) mutates raw text nodes directly, bypassing the undo stack—so **Ctrl+Z cannot undo Replace All**.
  7. **Fake ruler (`resume-editor.html:233–235`):** The inch ruler `1"…8"` is purely decorative (`<span>` grid) and doesn't align with margins or zoom.
  8. **Print-based PDF export (`downloadAsPdfPrint`)** depends on browser print dialogs and user settings ("Headers & footers", margins, scaling), rather than generating a true clean, repeatable PDF (`@react-pdf` / `Playwright` / `WeasyPrint` / `jsPDF`+vector text).
  9. **`.doc` export is fake HTML-as-DOC:** `downloadAsWordDoc()` (`js/resume-store.js:320–337`) outputs an HTML file with a `.doc` extension (`application/msword`), triggering Microsoft Word's *"The file format and extension don't match"* security warning dialog! Use `.docx` (via the `docx` npm library or `python-docx`) so Word opens it cleanly with zero warnings.
  10. **No automated dirty-state recovery (draft autosave)** if the tab crashes before clicking Save.
  11. **Inconsistent `showWelcomePopupIfFresh()` key listener (`L692–699`):** Uses `{ once: true }` on `document` `keydown` — pressing **any** key (like `Tab` or `ArrowDown`) consumes the listener, so pressing `Escape` afterwards won't close the welcome modal!
  12. **Privacy / UX flaw in IP Geolocation:** `detectLocationAndTimeZone()` (`L622–654`) makes outbound requests to two third-party APIs (`ipapi.co` and `ipwho.is`) on login just to greet Reign—even though `Intl.DateTimeFormat().resolvedOptions().timeZone` already knows the exact local time zone locally in 0 ms with zero external tracking!

### P1-5: `script.js` Quality, Contact Form UX & Data Handling Bugs
- **File:** `script.js`
- **What's wrong:**
  1. **Misleading Contact Form button text:** Even when the Python SQLite backend saves the inquiry directly to the Inbox, the submit button in `index.html:1517` literally says **`Compose Email to Jordan`**.
  2. **Mailto fallback fragility:** On GitHub Pages, `window.location.href = mailtoUrl` silently does nothing for employers using webmail (Gmail/Outlook Web) with no OS default mail handler. Add a real free form backend (**Formspree / Web3Forms / Cloudflare Worker + Resend**) AND show a "Copy message / open Gmail Web" fallback.
  3. **No client-side email format check** on `#contact-form` (`novalidate` disables native browser validation, and `script.js:684` only checks `!senderEmail`, not email syntax!).
  4. **Unnecessary dead code:** `data-profile-link="resumePdf"` and `data-resume-label` (`script.js:261–278`) target HTML elements that no longer exist.
  5. **Hover-to-expand image lightbox (`initHoverImageExpand`) breaks keyboard & touch UX + potential layout/flicker issue:** Requiring a **2-second stationary mouse hold** is undiscoverable, inaccessible to keyboard users, and `void media.offsetWidth;` forces synchronous layout reflow on every hover. Also, clicking `expand-hint` or the card image triggers `triggerBtn.click()` indirectly instead of calling `openModal()` directly.
  6. **Theme flash (FOUC):** Theme initialization runs inside `DOMContentLoaded` (`script.js:972`), NOT inline in `<head>`. Users who prefer Dark Mode get a **blinding white flash** on every page load before JS executes!

---

## 5. Medium-Priority / P2 Findings (Performance, Dead Code, Accessibility & UX)

### P2-1: Massive CSS Bloat & Dead Selectors
- **Files:** `styles.css` (**4,887 lines / 92.9 KB**), `resume-editor.css` (**792 lines / 13.6 KB**)
- **Exact verified waste:**
  - **`styles.css` L3307–L3666 (~360 lines):** Entire unused **`CLAIRE'S BUILT-IN INTERNAL WEB BROWSER MODAL`** CSS block (`.claire-browser-*`, `.cb-*` — 50 selector references) left behind after removing the browser modal.
  - **`styles.css` L3279 & L3301:** Unused `.is-web-active` and `.ai-browser-launch` rules.
  - **33 completely unused classes** detected across `styles.css` (including `.cert-icon`, `.platform-juniper`, `.ai-msg-user`? *verify dynamic generation*).
  - **3 duplicate top-level selector blocks:** `.profile-chip` (`L634` & `L2790`), `.course-platform` (`L1280` & `L2065`), and `.project-media` (`L1543` & `L1651`) — classic cascade drift from appending overrides instead of editing original rules.
  - **27 `!important` declarations** (`20` in `styles.css`, `7` in `resume-editor.css`) — a symptom of specificity fights.
  - **Zero CSS modularization or minification** — `index.html` downloads 93 KB of raw CSS (including C16 guide styles and MFA modal styles even if unused) and `resume-editor.html` loads all 93 KB of `styles.css` just to reuse `.btn` and `.modal-*`!

### P2-2: Unoptimized & Orphaned Image Assets (~1.9 MB Wasted)
- **Directory:** `assets/images/`
  - **935 KB of completely unused orphaned files** still sitting in the repo:
    - `project-dns-resolver.jpg` (**435,785 bytes** — unused)
    - `project-linux-monitor.jpg` (**499,837 bytes** — unused)
  - **981 KB of oversized template JPEGs** actively loaded on `index.html`:
    - `project-ad-m365.jpg` (**547,224 bytes**!)
    - `project-helpdesk.jpg` (**433,583 bytes**!)
    - Both should be resized to card display dimensions (e.g., `800×450`) and compressed to **WebP/AVIF (~35–70 KB each)** — an **85%+ byte reduction**!
  - **Zero `srcset` / `<picture>` responsive images**, and **`loading="eager"` missing `fetchpriority="high"`** on hero portrait.
  - **External YouTube `<iframe>` loads ~500+ KB of third-party scripts immediately on `francophone-mobility.html`** — replace with a **lite-youtube facade** (static thumbnail + click-to-load `youtube-nocookie.com` privacy-enhanced embed!).

### P2-3: Cumulative Layout Shift (CLS) — 15 Images Missing `width` & `height`
- **`index.html`:** **13 `<img>` tags** missing `width` and/or `height` (e.g. `juniper.svg`, `comptia.svg`, `project-helpdesk.jpg`, `project-ad-m365.jpg`, `project-dns-resolver-real.png`, `project-linux-monitor-real.png`, `efset.svg`, `tcf-canada.svg`, etc.).
- **`francophone-mobility.html`:** **2 `<img>` tags** missing `width` (`tcf-canada.svg`, `efset.svg`).
- **Fix:** Add explicit intrinsic `width` and `height` attributes (or CSS `aspect-ratio`) to every single `<img>`.

### P2-4: Accessibility (WCAG 2.1 AA) Defects
1. **Verified Color Contrast Failures:**
   - `--text-muted` (`#64748b`) on `--bg-alt` (`#f1f5f9`) = **`4.34:1`** *(fails WCAG AA `4.5:1` for normal body text!)* Darken light-mode `--text-muted` to `#475569` (`6.9:1` on `#f1f5f9`) or `#526074`.
   - White (`#ffffff`) on `.word-top-primary` (`#0d9488`) in `resume-editor.css` = **`3.74:1`** *(fails WCAG AA `4.5:1`!)* Switch button background to `#0f766e` (`5.47:1`).
2. **No `prefers-reduced-motion` media query** in either `styles.css` or `resume-editor.css` — animations/transitions run even for users with vestibular disorders.
3. **No `prefers-color-scheme: dark` auto-detection** — always defaults to `data-theme="light"` on first visit.
4. **No focus trap inside any modal** (`project-modal`, `resume-download-modal`, `reign-mfa-modal`, `welcome-reign-modal`, `history-drawer`, `inbox-drawer`) — pressing `Tab` escapes behind the modal backdrop into the inert background page! Use native `<dialog>` (`.showModal()`) or a clean focus-trap helper + `inert` attribute.
5. **Interactive `<button>` accessibility in `index.html`:** Hero `#contact` CTA and modal close work, **but** the `project-media` click target is a `<div>` (`script.js:798`) with no `role="button"`, `tabindex="0"`, or keyboard Enter/Space handler.
6. **Dark mode missing in `resume-editor.css`:** Zero `[data-theme="dark"]` rules exist in `resume-editor.css`.
7. **Live chat `aria-live="polite"`** on `#ai-messages` announces entire HTML dumps (including source URLs) to screen readers; keep message announcements concise.
8. **YouTube iframe has deprecated `frameborder="0"` attribute** (`francophone-mobility.html:182`) — replace with CSS `border: 0`.
9. **Inline `style=""` attributes** exist in `index.html` (2: language progress bars) and `francophone-mobility.html` (1: `#fm-progress-bar`). Minor, easy to convert to CSS classes or custom properties.

### P2-5: Copy Clarity, Credibility & Consistency Issues
- **`"Toronto, ON · Available"` (`index.html:255`) vs. Francophone Mobility (`francophone-mobility.html`):** Employers reading *"Available in Toronto"* right next to *"seeking an eligible job offer and employer-specific work permit"* may wonder whether you are already physically in Canada with temporary status or relocating abroad. Clarify your exact availability and work-permit status transparently in one crisp sentence.
- **Future/current date ambiguity (`"2023 – 2026"`):** `Nakitende Milly Investments | 2023 – 2026` (`index.html:926`, `js/resume-store.js:78`) should read `"2023 – Present"` (or exact end month/year) rather than implying a completed future span.
- **`"4 Industry Certifications"` vs. 6 verifiable links:** Clarify as `"4 Certification Programs (6 Verified Badges)"` so the NSE 1–3 grouping feels transparent rather than inflated. Note also that hiring managers know Coursera certificates and Fortinet NSE 1–3 are **entry-level/awareness credentials**—pairing them with a real **CompTIA A+ / Network+ / Security+ / AZ-900 / MS-900** roadmap ("In Progress" with realistic target dates, never claiming earned!) signals serious progression.
- **Resume Experience entries have zero bullet points / impact metrics:** In `index.html:890–930` and `js/resume-store.js:75–78`, your three real jobs list titles and dates with **no quantified achievements** (e.g., how many workstations/students supported at Saviour High School, how many club members mentored, what retail customer volume/CSAT you handled).
- **Typo in Cloudflare Worker URL:** `claire-portifolio-ai` (*portifolio* → *portfolio*).
- **`index.html` `resume-editor` link:** Exposing an **`Edit Resume`** lock button directly in the main hero CTA row (`index.html:196`) adds clutter and invites curious visitors/attackers to poke at your admin panel. Put admin entry in a subtle footer link or remove it entirely from the public hero (let employers use the 4 hero slots for high-value hiring actions!).
- **Missing Cookie/Privacy/AI Notice:** Claire logs messages to Gemini/Cloudflare and `script.js` calls third-party APIs (Wikipedia, Stack Exchange, MDN, EmailJS, ipapi/ipwho). Add a subtle one-line privacy note below Claire's composer (e.g., *"Don't paste confidential company data"*).

---

## 6. Low-Priority / P3 Findings (SEO, PWA, Tooling, Docs & Maintainability)

### P3-1: Incomplete SEO & Social Share Metadata
- **All 3 HTML pages are missing:**
  - `<link rel="canonical" href="https://sphere-45fg.github.io/Portfolio/..." />`
  - `<meta property="og:image" content="..." />` (and `og:url`, `og:site_name`) — sharing on LinkedIn or Slack produces a **blank, imageless link card**!
  - `<meta name="twitter:card" content="summary_large_image" />`
  - `<link rel="icon" type="image/svg+xml" href="favicon.svg" />` (and `apple-touch-icon`) — browser logs a **`404 /favicon.ico`** error on every load!
  - **JSON-LD `Person` structured data** (`<script type="application/ld+json">`) for Google rich results.
- **`francophone-mobility.html`** lacks Open Graph (`og:title`, `og:description`) tags entirely.
- **`robots.txt` anti-pattern:** `Disallow: /resume-editor.html` and `Disallow: /backend/` politely **publish the exact URLs of your private admin page and backend folder** to anyone running reconnaissance. Rely on real authentication, not `robots.txt` secrecy. (Also note: `resume-editor.html` already has `<meta name="robots" content="noindex, nofollow" />`.)

### P3-2: Invalid / Incomplete PWA Manifest
- **`manifest.webmanifest`:** Missing required `"icons"` array (`192×192` and `512×512` PNGs), `"id"`, and `"scope"`. As written, browsers will not treat the site as an installable PWA. Also `resume-editor.html` doesn't link the manifest (fine if intentionally excluded, just note clearly).

### P3-3: Documentation Drift
- **`AI_API_SETUP.md`** still references the deprecated **`gemini-2.5-flash`** (L31, L37, L49, L52) and claims the header switches to `"Live LLM Connected · gemini-2.5-flash"` (no longer true in current `ai-consultant.js`!).
- **`HOW_TO_CUSTOMIZE.md`** still says *"pure HTML, CSS, and JavaScript"* with no mention of `backend/server.py`, `.env`, `start-portfolio.ps1`, Claire, Cloudflare Worker, or Resume Studio. Also points to `assets/images/project-dns-resolver.jpg` and `project-linux-monitor.jpg` (the orphaned files!).
- **`js/profile-config.js` L103** still mentions `ai/temperature: 0.55` in docs while set to `0.35`, and lists unused `apiUrl` / `apiKey` fields inviting accidental secret commits.
- **No `README.md`** at the repository root! A GitHub portfolio repo without a strong `README.md` (with screenshots, architecture diagram, live link, tech stack, and setup instructions) leaves huge recruiter value on the table.

### P3-4: Zero Engineering Tooling, Bundling, Tests, or CI/CD
- No `package.json` / build script (HTML/CSS/JS shipped completely unminified — **~300 KB of raw CSS+JS** before images!).
- No **ESLint / Prettier / Stylelint / Ruff / HTMLHint** configuration.
- No **automated test suite** inside the repository (tests only lived transiently in external scratch files).
- No **GitHub Actions workflow** (`.github/workflows/ci.yml`) to validate HTML, check broken links, lint JS/Python, run Claire routing tests, check secret leaks (`gitleaks`), and deploy automatically.
- No **cache-busting** (`styles.css?v=...` or content hashes) — returning recruiters on GitHub Pages can easily get stale `profile-config.js` or `ai-consultant.js` from browser cache after updates.
- No **trailing newlines** at EOF on `index.html` and `styles.css`.
- **`start-portfolio.ps1`** spawns a `Start-Job` background sleep to open the browser (`L21–27`) that leaves a background job hanging and assumes port `8000` is ready after exactly 1 second; better to poll `/api/health` cleanly or run Python and open once listening.

---

## 7. File-by-File Quick Reference

| File | Size / Lines | Highest-Priority Issues |
| --- | --- | --- |
| `index.html` | 84.6 KB / 1,696 L | Visible `Template` badges & phone config string; `Edit Resume` cluttering hero; 13 imgs missing `width`/`height`; missing favicon, canonical, `og:image`, Twitter Card, JSON-LD; `Compose Email` label mismatch; non-keyboard clickable `.project-media` `<div>`; FOUC theme flash. |
| `francophone-mobility.html` | 35.8 KB / 687 L | Eager third-party YouTube iframe (use lite facade + `youtube-nocookie.com`); deprecated `frameborder="0"`; missing OG/canonical/favicon; 2 imgs missing `width`. |
| `resume-editor.html` | 17.0 KB / 342 L | Decorative ruler; no dark mode; loads full 93 KB `styles.css`; exposes admin UI behind bypassable client MFA on GitHub Pages. |
| `styles.css` | 93.0 KB / 4,887 L | ~360 lines dead internal-browser CSS (`L3307–3666`); unused `.is-web-active`/`.ai-browser-launch`; 3 duplicate top-level selectors; 20 `!important`; `#64748b` on `#f1f5f9` fails WCAG AA (`4.34:1`); no `prefers-reduced-motion` or `prefers-color-scheme`. |
| `resume-editor.css` | 13.6 KB / 792 L | Sticky `.word-ribbon` `top: 59px` breaks when topbar wraps (`L235`); white on `#0d9488` fails WCAG AA (`3.74:1`); 7 `!important`; zero dark mode styles. |
| `script.js` | 40.0 KB / 985 L | Unescaped `innerHTML` in `hydrateFromConfig`; stored XSS via `dlPreview.innerHTML = current.html`; 404/405 console spam from `/api/analytics` & `/api/inquiries` on GitHub Pages; dead `resumePdf` code; missing email regex validation; 2s hold lightbox UX & forced reflow; theme FOUC. |
| `js/profile-config.js` | 5.7 KB / 145 L | `showTemplateBadges: true`; empty `phone`; typo `claire-portifolio-ai`; publicly ships EmailJS IDs; lacks explicit `enableLocalBackend` toggle. |
| `js/ai-consultant.js` | 106.6 KB / 2,083 L | Giant monolith; duplicated candidate facts; 404 console spam on GitHub Pages (`/api/health`, `/api/research`); RAG runs unnecessarily on follow-ups; `CERT_LINKS` ignores `profile-config` NSE edits; `escapeHtml` skips `'`; markdown regex edge cases; ignores Stack Exchange `backoff`; dead `RESUME_PDF` & `data-ai-search`. |
| `js/resume-auth.js` | 25.5 KB / 681 L | **P0:** Client-side MFA bypassable in 1 line; static-salt single-pass SHA-256 hash in client source; browser EmailJS abuse risk; on-screen `previewCode` fallback. |
| `js/resume-store.js` | 16.8 KB / 490 L | Literal `"Phone number :"` in `ORIGINAL_RESUME_HTML`; HTML-as-`.doc` warning; print-dialog PDF; silent `localStorage` quota failure; duplicate `/api/health` call; local/DB version drift. |
| `js/resume-editor.js` | 27.9 KB / 710 L | Deprecated `execCommand`; non-standard `window.find`; 6 native `prompt`/`confirm`; unvalidated `createLink` (`javascript:`); Find/Replace skips undo stack; `{ once: true }` Escape bug; unnecessary third-party IP geolocation (`ipapi.co` / `ipwho.is`); unencoded `mailto:` recipient. |
| `backend/server.py` | 47.6 KB / 1,136 L | **P0:** Leaks `otpForEmailJs` in HTTP JSON; SSRF redirect + DNS rebinding bypass; unauthenticated `/api/resume/seed` (stored XSS); hardcoded weak `DEFAULT_PASSWORD_HASH`. **P1:** SQLite connections never closed; no WAL/indexes/TTL purge; unhandled `ValueError` 500s; missing `429` fallback; backslash/sidecar static block gaps; directory listing enabled; no rate limit or CSP; `ThreadingHTTPServer` not prod-ready. |
| `api/cloudflare-worker.js` | 8.4 KB / 207 L | **P0:** Open proxy — client controls `systemPrompt` & `model`; CORS bypassed trivially by scripts; zero rate limit / Turnstile / payload size limit; leaks upstream error bodies. |
| `assets/images/*` | ~2.1 MB | 935 KB orphaned JPGs; 981 KB oversized template JPGs; **real screenshots contradict claims / show math & naming bugs**. |
| `manifest.webmanifest`, `robots.txt`, `sitemap.xml` | < 1 KB | Missing PWA icons/`id`/`scope`; `robots.txt` reveals `/resume-editor.html` and `/backend/`; `sitemap.xml` missing `<lastmod>`. |
| `AI_API_SETUP.md`, `HOW_TO_CUSTOMIZE.md` | ~5.4 KB | Stale model names (`gemini-2.5-flash`), stale architecture notes, orphaned filenames; **no root `README.md`**. |
| Git repo root | `../.git` | **P0:** Stray `git init` on parent `Desktop\` directory instead of inside `Portfolio-website\`. |

---

## 8. Prioritized 30-Day Remediation Roadmap

### Week 1 — Stop the Bleeding (Quick Wins, Huge Recruiter Impact)
1. **Fix Git immediately:** Audit/remove stray `Desktop\.git`, run `git init` inside `Portfolio-website\`, verify `.gitignore`, commit clean baseline.
2. **Eliminate all public `"Template"` artifacts:** Hide phone row when blank, remove `"Phone number :"` from resume HTML, add your headshot (`profile-photo.jpg`), remove/replace `"Repo Link Template"` buttons and `"Screenshot Template"` badges, remove `Edit Resume` from the hero CTA row.
3. **Fix both real project screenshots:** Fix Nexora's RAM math (`3.2/3.8 = 84%`, not `15%`) and `ps` self-CPU spike; rename `import socket.py` → `dns_resolver.py` and actually implement `socket.getaddrinfo()` deduplication; recapture clean terminal screenshots.
4. **Lock down `cloudflare-worker.js`:** Hardcode Claire's `systemPrompt` and allowed model inside the Worker, cap body/message length, add Cloudflare Rate Limiting (e.g., 20 req / 10 min / IP) + stop leaking upstream error details.
5. **Fix GitHub Pages `404`/`405` spam:** Add an explicit `enableLocalBackend: false` flag in `js/profile-config.js` (auto-true only on `localhost` / `127.0.0.1`) and share a single cached backend check.
6. **Delete waste:** Remove `project-dns-resolver.jpg` and `project-linux-monitor.jpg` (**-935 KB**), delete dead internal-browser CSS (`styles.css:L3307–3666`, **-360 lines**), compress remaining JPEGs to WebP (**-850 KB**).

### Week 2 — Real Security & Backend Hardening
1. **Fix Resume Studio auth honestly:** Either remove the public-facing fake MFA editor from GitHub Pages (manage resume via Git/Markdown + automated PDF build!) **OR** run it strictly behind a real server-side auth provider (Cloudflare Access / GitHub OAuth / server-side `scrypt` + SMTP OTP — never returning OTPs in HTTP responses!).
2. **Add HTML sanitization everywhere:** Run DOMPurify on frontend renders (`dlPreview`, editor paste/load) and `nh3`/`bleach` on Python backend; validate `createLink` URLs.
3. **Harden `backend/server.py`:** Fix connection leaks (`contextlib.closing`), enable SQLite `WAL` mode + indexes + TTL cleanup, fix SSRF redirect handler (block redirects to private IPs & non-80/443 ports), remove unauthenticated `/api/resume/seed`, add proper `try/except` `400`/`413` handling, normalize backslashes + disable directory listing, add CSP/XFO/Permissions-Policy headers, add Gemini `429` fallback, and add per-IP rate limiting.
4. **Add a real Contact Form backend** on GitHub Pages (Formspree / Cloudflare Worker + Resend) so employers don't hit dead `mailto:` links.

### Week 3 — Architecture, Accessibility & UX Polish
1. **Create a single source of truth (`data/profile.json`):** Generate/hydrate portfolio cards, terminal outputs, resume baseline, and Claire's knowledge from **one** JSON file so you never update facts in 6 places.
2. **Break up `js/ai-consultant.js`** into small ES modules (`claire/config.js`, `claire/glossary.js`, `claire/search.js`, `claire/llm.js`, `claire/markdown.js`, `claire/ui.js`) and skip live Web RAG on short conversational follow-ups.
3. **Replace deprecated editor pieces** (or adopt **TipTap / Quill** for rich editing, **custom HTML modals** instead of `prompt()`/`confirm()`, and **`docx`** library for genuine `.docx` Word exports!).
4. **Fix all WCAG AA & UX issues:** Darken `--text-muted` (`#475569`) and `.word-top-primary` (`#0f766e`), inline dark-mode `<head>` script (zero FOUC), respect `prefers-color-scheme` and `prefers-reduced-motion`, migrate modals to native `<dialog>` (free focus trap + Escape!), add explicit `width`/`height` on all 15 images, add lite-youtube facade on `francophone-mobility.html`, fix `.word-ribbon` sticky height bug via flex layout (not hardcoded `top: 59px`), add resume experience bullet points with concrete metrics.

### Week 4 — Production Polish, SEO & CI/CD
1. **Complete SEO & PWA:** Add `favicon.svg`, `apple-touch-icon`, `og:image` (1200×630 branded card), `twitter:card`, `canonical`, JSON-LD `Person` schema, and `192×192`/`512×512` PNG icons in `manifest.webmanifest`. Clean `robots.txt` so it stops naming `/resume-editor.html`.
2. **Add Vite (optional lightweight bundler) or clean build script** for CSS/JS minification + hashed cache-busting filenames.
3. **Add automated CI (`.github/workflows/ci.yml`):** HTML validation, dead-link checker, ESLint, Ruff (`backend/server.py`), unit tests (Claire accuracy + backend security/SSRF/auth tests committed under `tests/`), and secret scanning (`gitleaks`).
4. **Write a crisp root `README.md`** and update `AI_API_SETUP.md` / `HOW_TO_CUSTOMIZE.md` so documentation matches reality 100%.

---

## Final Bottom Line

You already solved the hardest part most candidates miss: **building something differentiated, empathetic to Canadian hiring managers, and memorable.** Now give it the engineering rigor to match the cybersecurity and IT Support credentials on your resume—starting with **fixing the Desktop `.git` repo, fixing your two real project screenshots, removing visible `"Template"` placeholders, locking down your Cloudflare Worker proxy, and either replacing or removing the bypassable client-side MFA.** Do those five things first, and this site goes from a vulnerable prototype to a genuinely impressive full-stack engineering portfolio.
