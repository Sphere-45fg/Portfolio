# How to Customize & Maintain Your Portfolio

This portfolio uses **`data/profile.json`** as its single source of truth alongside runtime settings in **`js/profile-config.js`**, modular frontend scripts (`js/claire/*`, `script.js`), an optional local full-stack backend (`backend/server.py` + SQLite), and a hardened Cloudflare Worker (`api/cloudflare-worker.js`).

---

## 1. Update Candidate Facts, Credentials, Projects & Experience
1. Edit **`data/profile.json`** (contact info, certifications, projects, snippets, experience bullets, languages).
2. Sync to the frontend bundle:
   ```bash
   npm run sync-data
   ```
   This regenerates `js/profile-data.js`, keeping `script.js`, Resume Studio baseline `v1`, and Claire in sync automatically.

---

## 2. Add Your Personal Headshot & Project Screenshots
- **Headshot:** Save a compressed portrait (< 80 KB, 4:5 or 1:1 ratio) to `assets/images/profile-photo.jpg`. While absent, the site displays the crisp monogram `assets/images/profile-placeholder.svg`.
- **Project Media:** Active project previews live in `assets/images/`:
  - `project-helpdesk.webp` (plus `project-helpdesk.jpg` fallback)
  - `project-ad-m365.webp` (plus `project-ad-m365.jpg` fallback)
  - `project-dns-resolver-real.png` (matches `projects/dns_resolver.py`)
  - `project-linux-monitor-real.png` (matches `projects/nexora-health-check.sh`)
- Whenever you add a real lab screenshot, resize to `800×450` (16:9) and encode as WebP (`ffmpeg -i input.png -vf scale=800:450 -c:v libwebp -quality 80 output.webp`).

---

## 3. Configure Phone Number & Static Contact Form Delivery
Open `js/profile-config.js`:
- **`contact.phone`**: Leave `""` to keep the Phone row cleanly hidden on the public page and resume, or add your phone number (e.g. `"+1 (416) 555-0199"`) to reveal it automatically.
- **`contact.formEndpoint`**: Paste an optional Formspree or Web3Forms HTTPS endpoint for direct static-site email delivery. Without one, the Contact form automatically offers **Open in Gmail Web**, **Open Default Mail App**, and **Copy Formatted Message**.

---

## 4. Run Local Full-Stack Mode (Resume Studio + Employer Inbox)
1. Copy `.env.example` to `.env` (never commit `.env`).
2. Generate a salted `scrypt` password hash for Resume Studio:
   ```bash
   python backend/server.py --hash-password
   ```
   Paste the output `REIGN_ADMIN_PASSWORD_HASH=...` into `.env`.
3. *(Optional)* Configure `RESEND_API_KEY` or `SMTP_*` variables in `.env` for email OTP delivery; on `127.0.0.1` without email relay configured, OTP codes print securely in your local server terminal only (never in HTTP responses).
4. Start the server:
   - Windows: `.\start-portfolio.ps1`
   - Linux / macOS / WSL: `./start-portfolio.sh`

---

## 5. Validate & Deploy to GitHub Pages
Before pushing changes:
```bash
npm run lint
npm test
npm run build
```
Push the repository to GitHub (or publish `dist/` via GitHub Actions Pages) so your live portfolio updates cleanly with cache-busted asset hashes.
