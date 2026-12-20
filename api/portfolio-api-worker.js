/**
 * ============================================================================
 * CLOUDFLARE WORKER — HARDENED RESUME STUDIO, TOTP MFA & INBOX API (D1)
 * ============================================================================
 * Powers Resume Studio (Edit Resume), live resume versioning, Employer Inquiry
 * Inbox, and privacy-friendly analytics on both GitHub Pages and localhost.
 *
 * Security Architecture:
 *   - Password verification: PBKDF2-SHA256 (100,000 iterations, per-hash salt,
 *     constant-time Web Crypto timingSafeEqual) stored only in Worker Secret
 *     `OWNER_PASSWORD_HASH`.
 *   - 2nd Factor MFA: RFC 6238 TOTP (Google / Microsoft Authenticator / Authy)
 *     using Web Crypto HMAC-SHA1, ±1 30s window, + D1 replay protection stored
 *     only in Worker Secret `OWNER_TOTP_SECRET`.
 *   - Brute-Force Protection: Cloudflare Rate Limiting binding + D1 5-failure
 *     15-minute lockout per IP and account.
 *   - Sessions: 32-byte CSPRNG opaque tokens stored as SHA-256 digests in D1
 *     (12-hour TTL, immediate revocation on /api/auth/logout).
 *   - XSS Defense: Strict allowlist HTML sanitizer on every resume save & read.
 */

const AUTHORIZED_EMAIL = "kimsoft132@gmail.com";
const MAX_BODY_BYTES = 512_000; // 512 KB cap for resume documents
const MAX_AUTH_BODY_BYTES = 8_192;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const LOCKOUT_MAX_FAILURES = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/;

const DEFAULT_SETTINGS = {
  fontFamily: "'Calibri', 'Inter', 'Segoe UI', Arial, sans-serif",
  fontSize: "11pt",
  lineHeight: "1.45",
  marginPreset: "normal"
};

const BASELINE_RESUME_HTML = `
<h1 class="doc-name">ASIIMWE JORDAN REIGN</h1>
<p class="doc-contact">Toronto, Ontario, Canada | kimsoft132@gmail.com</p>
<p class="doc-meta"><strong>LinkedIn:</strong> <a href="https://www.linkedin.com/in/asiimwe-jordan-080859365" target="_blank" rel="noopener noreferrer">www.linkedin.com/in/asiimwe-jordan-080859365</a><br><strong>Portfolio / GitHub:</strong> <a href="https://sphere-45fg.github.io/Portfolio/" target="_blank" rel="noopener noreferrer">https://sphere-45fg.github.io/Portfolio/</a></p>
<p class="doc-meta"><strong>Immigration Pathway:</strong> Eligible for Canada's LMIA-exempt Francophone Mobility Program (Code C16) for employers outside Quebec — seeking a qualifying Canadian IT Support job offer to apply for an employer-specific work permit.</p>
<hr class="doc-divider">
<h2>PROFESSIONAL SUMMARY</h2>
<p>Entry-level IT Support professional with hands-on experience in Windows, Linux, Microsoft 365, Active Directory, ticket management, and technical troubleshooting. Skilled in incident triage, user account administration, hardware diagnostics, technical documentation, and bilingual (EN/FR) customer support. Seeking an IT Help Desk, IT Support Technician, or Service Desk Analyst opportunity.</p>
<h2>CERTIFICATIONS</h2>
<ul>
  <li>Google IT Support Professional Certificate</li>
  <li>Microsoft IT Support Specialist</li>
  <li>Google Cybersecurity Professional Certificate</li>
  <li>Fortinet Network Security Expert (NSE) 1–3</li>
</ul>
<h2>TECHNICAL SKILLS</h2>
<ul>
  <li><strong>Operating Systems:</strong> Windows 11, Linux, macOS.</li>
  <li><strong>IT Support:</strong> Incident Management, Ticket Triage, Hardware &amp; Software Troubleshooting, Technical Documentation, Remote Support, Root Cause Analysis, Escalation Procedures, SLA Awareness.</li>
  <li><strong>Identity &amp; Access Management:</strong> Active Directory, AD DS, LDAP, User Provisioning, Group Policy (GPO), Access Control (RBAC).</li>
  <li><strong>Networking:</strong> TCP/IP, DNS, DHCP, Network Troubleshooting, Networking Fundamentals.</li>
  <li><strong>Mobile Operating Systems &amp; Devices:</strong> iOS, Android.</li>
  <li><strong>Productivity Platforms:</strong> Microsoft 365.</li>
  <li><strong>Scripting &amp; Automation:</strong> Bash, Python, PowerShell.</li>
  <li><strong>Tools:</strong> Linux CLI Utilities, PowerShell, ServiceNow, Ticketing Systems.</li>
</ul>
<h2>IT SUPPORT PROJECTS</h2>
<h3>1. IT HELP DESK &amp; SERVICE DESK OPERATIONS</h3>
<ul>
  <li>Handled 250+ tickets involving incident management, ticket triage, Windows troubleshooting, Microsoft 365 support, Active Directory, LDAP, hardware diagnostics, software installation, DNS, DHCP, and TCP/IP troubleshooting through hands-on service desk simulations.</li>
  <li>Applied incident documentation, escalation procedures, root cause analysis, and SLA awareness.</li>
</ul>
<h3>2. ACTIVE DIRECTORY &amp; MICROSOFT 365 ADMINISTRATION LAB</h3>
<ul>
  <li>Administered user provisioning, password resets, OU structuring, RBAC security groups, and Group Policy Objects (GPO) in a Windows Server AD DS and Microsoft 365 lab environment.</li>
</ul>
<p><strong>Technologies:</strong> Active Directory, Windows Server, AD DS, Group Policy (GPO), RBAC, Microsoft 365, PowerShell.</p>
<h3>3. PYTHON DNS RESOLVER</h3>
<ul>
  <li>Developed a Python CLI utility (dns_resolver.py) for forward DNS resolution, hostname-to-IPv4 mapping, and deduplicated multi-address retrieval via socket.getaddrinfo().</li>
  <li>Implemented hostname validation, duplicate IP filtering, and graceful exception handling for NXDOMAIN and network errors.</li>
</ul>
<p><strong>Technologies:</strong> Python, DNS, socket.getaddrinfo(), Input Validation, Exception Handling, CLI.</p>
<h3>4. LINUX SYSTEM HEALTH MONITORING TOOL</h3>
<ul>
  <li>Developed a Bash utility (nexora-health-check.sh) for system diagnostics monitoring CPU (/proc/stat), RAM, disk, swap, top processes, and network connectivity.</li>
  <li>Implemented configurable resource threshold alerts, self-filtered process telemetry, upfront CLI dependency validation, and structured health reporting.</li>
</ul>
<p><strong>Technologies:</strong> Bash, Linux, /proc/stat, awk, df / free, ps / uname, Automation.</p>
<h2>RELEVANT EXPERIENCE</h2>
<p><strong>School Assistant Computer Lab Technician</strong><br>Saviour High School | Mar 12, 2025 – Nov 16, 2025</p>
<ul>
  <li>Prepared and maintained lab workstations prior to classes, troubleshooting OS boot issues, peripheral faults, and classroom software errors.</li>
  <li>Supported students and teachers during live lab sessions with clear, jargon-free guidance and timely issue resolution.</li>
  <li>Performed routine software checks, workstation organization, and issue logging to minimize classroom downtime.</li>
</ul>
<p><strong>School Programming Club Vice President</strong><br>Princess Diana High School | Sep 2, 2024 – Dec 4, 2024</p>
<ul>
  <li>Co-facilitated peer coding sessions covering programming fundamentals, debugging techniques, and structured problem solving.</li>
  <li>Helped club members troubleshoot local development setup, syntax errors, and runtime issues collaboratively.</li>
</ul>
<p><strong>Retail Sales Associate</strong><br>Nakitende Milly Investments | 2023 – Present</p>
<ul>
  <li>Assisted customers daily with product inquiries and issue resolution, demonstrating patience, clear communication, and calm de-escalation.</li>
  <li>Managed point-of-sale transactions, inventory tracking, and daily operational handoffs with accuracy and accountability.</li>
</ul>
<h2>EDUCATION</h2>
<p><strong>Uganda Certificate of Education (UCE)</strong><br>Secondary Education<br>Relevant Subject: Information and Communications Technology (ICT).</p>
<h2>LANGUAGES</h2>
<ul>
  <li><strong>English:</strong> C1 Advanced (CEFR) – EF SET 65/100.</li>
  <li><strong>French:</strong> B1 Intermediate (CEFR) – TCF Canada | NCLC 5 Speaking and Listening.</li>
</ul>
`.trim();

/* --------------------------------------------------------------------------
   CORS, HEADERS & BOUNDED JSON READER
   -------------------------------------------------------------------------- */
function parseCors(request, env) {
  const origin = (request.headers.get("Origin") || "").trim();
  const configured = (env.ALLOWED_ORIGIN || "https://sphere-45fg.github.io").trim();
  const allowLocal = String(env.ALLOW_LOCAL_DEV || "true").toLowerCase() === "true";
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const allowed = (origin !== "" && origin === configured) || (allowLocal && isLocal);

  return {
    allowed,
    origin,
    headers: {
      "Access-Control-Allow-Origin": allowed ? origin : configured,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Cache-Control": "no-store"
    }
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" }
  });
}

async function readBoundedJson(request, maxBytes) {
  const cl = request.headers.get("Content-Length");
  if (cl !== null) {
    const n = Number(cl);
    if (!Number.isFinite(n) || n < 0) return { error: "Invalid Content-Length.", status: 400 };
    if (n > maxBytes) return { error: "Request payload too large.", status: 413 };
  }
  if (!request.body) return { body: {} };

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return { error: "Request payload too large.", status: 413 };
    }
    chunks.push(value);
  }
  if (total === 0) return { body: {} };

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(merged));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { error: "JSON body must be an object.", status: 400 };
    }
    return { body: parsed };
  } catch {
    return { error: "Invalid JSON body.", status: 400 };
  }
}

/* --------------------------------------------------------------------------
   WEB CRYPTO HELPERS (PBKDF2-SHA256, RFC 6238 TOTP, CONSTANT-TIME COMPARE)
   -------------------------------------------------------------------------- */
function hexToBytes(hex) {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(digest));
}

function constantTimeBytesEqual(a, b) {
  const va = a instanceof Uint8Array ? a : new Uint8Array(a);
  const vb = b instanceof Uint8Array ? b : new Uint8Array(b);
  if (va.byteLength !== vb.byteLength) return false;
  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(va, vb);
  }
  let diff = 0;
  for (let i = 0; i < va.byteLength; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

async function timingSafeStringEqual(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(String(a))),
    crypto.subtle.digest("SHA-256", enc.encode(String(b)))
  ]);
  return constantTimeBytesEqual(ha, hb);
}

async function verifyPasswordPbkdf2(password, storedHash) {
  const parts = String(storedHash || "").trim().split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 100_000) return false;
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!salt || !expected || salt.length < 8 || expected.length !== 32) return false;

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    keyMaterial,
    256
  );
  return constantTimeBytesEqual(derived, expected);
}

function decodeBase32(base32Str) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = String(base32Str || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = alphabet.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

async function generateTotpCode(secretBytes, counter) {
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const hmac = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

async function verifyTotp(enteredCode, base32Secret, nowMs = Date.now()) {
  if (!/^\d{6}$/.test(enteredCode)) return { valid: false, step: 0 };
  const secretBytes = decodeBase32(base32Secret);
  if (secretBytes.length < 10) return { valid: false, step: 0 };

  const currentStep = Math.floor(nowMs / 1000 / 30);
  for (const offset of [-1, 0, 1]) {
    const step = currentStep + offset;
    const expected = await generateTotpCode(secretBytes, step);
    if (await timingSafeStringEqual(enteredCode, expected)) {
      return { valid: true, step };
    }
  }
  return { valid: false, step: 0 };
}

/* --------------------------------------------------------------------------
   SERVER-SIDE ALLOWLIST HTML SANITIZER (XSS DEFENSE-IN-DEPTH)
   -------------------------------------------------------------------------- */
const ALLOWED_TAGS = new Set([
  "h1", "h2", "h3", "p", "br", "hr", "ul", "ol", "li",
  "strong", "b", "em", "i", "u", "s", "sup", "sub",
  "a", "table", "thead", "tbody", "tr", "th", "td", "span", "div"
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

function escapeAttr(val) {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeInlineStyle(raw) {
  const low = String(raw || "").toLowerCase();
  if (/url\(|expression\(|javascript:|@import|behavior:/.test(low)) return "";
  const out = [];
  for (const part of String(raw || "").split(";")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    const rx = SAFE_STYLE_PROPS[prop];
    if (rx && rx.test(val)) out.push(`${prop}: ${val}`);
  }
  return out.join("; ");
}

export function sanitizeResumeHtml(dirtyHtml) {
  let s = String(dirtyHtml || "");
  // 1. Strip dangerous elements AND their entire contents
  s = s.replace(
    /<\s*(script|style|iframe|object|embed|svg|math|noscript|template|form|textarea|select|option)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ""
  );
  // Also strip unclosed dangerous opening tags
  s = s.replace(
    /<\s*\/?\s*(script|style|iframe|object|embed|svg|math|noscript|template|form|input|meta|link|base)\b[^>]*>/gi,
    ""
  );

  // 2. Allowlist remaining tags and strictly sanitize attributes
  s = s.replace(/<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (_, slash, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    if (slash) return `</${tag}>`;

    const safeAttrs = [];
    const attrRx = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m;
    let hasBlankTarget = false;
    while ((m = attrRx.exec(rawAttrs)) !== null) {
      const name = m[1].toLowerCase();
      const val = (m[2] ?? m[3] ?? m[4] ?? "").trim();
      if (name.startsWith("on")) continue;

      if (name === "class" && SAFE_CLASS_RE.test(val)) {
        safeAttrs.push(`class="${escapeAttr(val)}"`);
      } else if (name === "style") {
        const cleaned = sanitizeInlineStyle(val);
        if (cleaned) safeAttrs.push(`style="${escapeAttr(cleaned)}"`);
      } else if (tag === "a" && name === "href") {
        if (/^(https?:\/\/|mailto:)/i.test(val)) {
          safeAttrs.push(`href="${escapeAttr(val)}"`);
        }
      } else if (tag === "a" && name === "target" && val === "_blank") {
        hasBlankTarget = true;
        safeAttrs.push('target="_blank"');
        safeAttrs.push('rel="noopener noreferrer"');
      } else if ((tag === "td" || tag === "th") && (name === "colspan" || name === "rowspan")) {
        const num = parseInt(val, 10);
        if (Number.isInteger(num) && num >= 1 && num <= 10) {
          safeAttrs.push(`${name}="${num}"`);
        }
      }
    }

    if (tag === "a" && !hasBlankTarget && safeAttrs.some((a) => a.startsWith('href="http'))) {
      safeAttrs.push('target="_blank"');
      safeAttrs.push('rel="noopener noreferrer"');
    }

    return safeAttrs.length ? `<${tag} ${safeAttrs.join(" ")}>` : `<${tag}>`;
  });

  return s.trim();
}

/* --------------------------------------------------------------------------
   D1 DATABASE HELPERS
   -------------------------------------------------------------------------- */
async function ensureSeeded(db) {
  const row = await db.prepare("SELECT COUNT(*) AS cnt FROM resume_versions").first();
  if (!row || Number(row.cnt) === 0) {
    await db
      .prepare(
        `INSERT INTO resume_versions (version_number, label, note, saved_at, html, settings_json, is_active)
         VALUES (1, 'Original Resume', 'Initial baseline seeded on Cloudflare D1', ?, ?, ?, 1)`
      )
      .bind(new Date().toISOString(), sanitizeResumeHtml(BASELINE_RESUME_HTML), JSON.stringify(DEFAULT_SETTINGS))
      .run();
  }
}

function serializeVersionRow(row) {
  let settings = DEFAULT_SETTINGS;
  try {
    settings = { ...DEFAULT_SETTINGS, ...JSON.parse(row.settings_json || "{}") };
  } catch {
    settings = DEFAULT_SETTINGS;
  }
  return {
    id: `v${row.version_number}-${row.id}`,
    dbId: row.id,
    versionNumber: row.version_number,
    label: row.label,
    note: row.note || "",
    savedAt: row.saved_at,
    html: sanitizeResumeHtml(row.html),
    settings,
    isActive: Boolean(row.is_active)
  };
}

async function getResumeState(db) {
  await ensureSeeded(db);
  const { results } = await db
    .prepare("SELECT * FROM resume_versions ORDER BY version_number ASC, id ASC")
    .all();
  const versions = (results || []).map(serializeVersionRow);
  let currentIndex = Math.max(0, versions.length - 1);
  for (let i = 0; i < versions.length; i++) {
    if (versions[i].isActive) {
      currentIndex = i;
      break;
    }
  }
  return { versions, currentIndex };
}

async function checkLockout(db, ip) {
  const now = Date.now();
  for (const key of [`ip:${ip}`, `acct:${AUTHORIZED_EMAIL}`]) {
    const row = await db
      .prepare("SELECT locked_until FROM auth_lockouts WHERE lock_key = ?")
      .bind(key)
      .first();
    if (row && Number(row.locked_until) > now) {
      return { locked: true, retrySeconds: Math.max(1, Math.ceil((Number(row.locked_until) - now) / 1000)) };
    }
  }
  return { locked: false, retrySeconds: 0 };
}

async function recordFailure(db, ip) {
  const now = Date.now();
  for (const key of [`ip:${ip}`, `acct:${AUTHORIZED_EMAIL}`]) {
    const row = await db
      .prepare("SELECT failures, last_attempt FROM auth_lockouts WHERE lock_key = ?")
      .bind(key)
      .first();
    const failures = !row || now - Number(row.last_attempt) > LOCKOUT_WINDOW_MS ? 1 : Number(row.failures) + 1;
    const lockedUntil = failures >= LOCKOUT_MAX_FAILURES ? now + LOCKOUT_WINDOW_MS : 0;
    await db
      .prepare(
        `INSERT INTO auth_lockouts (lock_key, failures, last_attempt, locked_until)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(lock_key) DO UPDATE SET
           failures = excluded.failures,
           last_attempt = excluded.last_attempt,
           locked_until = excluded.locked_until`
      )
      .bind(key, failures, now, lockedUntil)
      .run();
  }
}

async function clearFailures(db, ip) {
  await db
    .prepare("DELETE FROM auth_lockouts WHERE lock_key IN (?, ?)")
    .bind(`ip:${ip}`, `acct:${AUTHORIZED_EMAIL}`)
    .run();
}

async function verifyBearerSession(request, db) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const rawToken = auth.slice(7).trim();
  if (!rawToken || rawToken.length < 24) return null;

  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();
  const row = await db
    .prepare("SELECT token_hash, email, issued_at, expires_at FROM auth_sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (now >= Number(row.expires_at)) {
    await db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return {
    tokenHash: row.token_hash,
    email: row.email,
    issuedAt: Number(row.issued_at),
    expiresAt: Number(row.expires_at)
  };
}

/* --------------------------------------------------------------------------
   INSTANT RECRUITER ALERT DISPATCHER (ntfy.sh + OPTIONAL WEBHOOK / RESEND)
   -------------------------------------------------------------------------- */
function sanitizeHeaderText(str, maxLen = 120) {
  return String(str || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .trim()
    .slice(0, maxLen);
}

async function notifyOwnerOfInquiry(env, inquiry) {
  const tasks = [];
  const inboxUrl = `${(env.ALLOWED_ORIGIN || "https://sphere-45fg.github.io").replace(/\/+$/, "")}/Portfolio/resume-editor.html`;
  const senderLine = inquiry.company ? `${inquiry.name} (${inquiry.company})` : inquiry.name;
  const bodyLines = [
    `From: ${senderLine}`,
    `Reply-To: ${inquiry.email}`,
    `Subject: ${inquiry.subject}`,
    "",
    String(inquiry.message || "").slice(0, 800)
  ].join("\n");

  // 1. Instant Phone / Desktop Push via ntfy (free, zero domain needed)
  const rawTopic = String(env.NOTIFY_NTFY_TOPIC || "").trim();
  if (rawTopic) {
    const ntfyUrl = /^https:\/\//i.test(rawTopic)
      ? rawTopic
      : `https://ntfy.sh/${encodeURIComponent(rawTopic)}`;
    tasks.push(
      fetch(ntfyUrl, {
        method: "POST",
        headers: {
          Title: sanitizeHeaderText(`Recruiter Inquiry: ${senderLine}`, 120) || "New Portfolio Inquiry",
          Priority: "high",
          Tags: "briefcase,email",
          Click: inboxUrl,
          Actions: `view, Open Employer Inbox, ${inboxUrl}`,
          "Content-Type": "text/plain; charset=utf-8"
        },
        body: bodyLines
      }).catch((err) => {
        console.error(JSON.stringify({ event: "notify_ntfy_error", error: String(err) }));
      })
    );
  }

  // 2. Optional Discord / Slack Webhook
  const webhookUrl = String(env.NOTIFY_WEBHOOK_URL || "").trim();
  if (/^https:\/\//i.test(webhookUrl)) {
    const payload = {
      content: `**New Portfolio Recruiter Inquiry**\n${bodyLines}\n\nInbox: ${inboxUrl}`,
      text: `New Portfolio Recruiter Inquiry\n${bodyLines}\n\nInbox: ${inboxUrl}`
    };
    tasks.push(
      fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).catch((err) => {
        console.error(JSON.stringify({ event: "notify_webhook_error", error: String(err) }));
      })
    );
  }

  // 3. Optional Resend Email Notification
  const resendKey = String(env.RESEND_API_KEY || "").trim();
  if (resendKey) {
    tasks.push(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: String(env.RESEND_FROM || "Portfolio Alerts <onboarding@resend.dev>"),
          to: [AUTHORIZED_EMAIL],
          reply_to: inquiry.email,
          subject: `[Portfolio Inquiry] ${inquiry.subject} — ${senderLine}`,
          text: `${bodyLines}\n\n---\nOpen Resume Studio Inbox: ${inboxUrl}`
        })
      }).catch((err) => {
        console.error(JSON.stringify({ event: "notify_resend_error", error: String(err) }));
      })
    );
  }

  if (tasks.length) {
    await Promise.allSettled(tasks);
  }
  return tasks.length;
}

/* --------------------------------------------------------------------------
   MAIN FETCH HANDLER
   -------------------------------------------------------------------------- */
export default {
  async fetch(request, env, ctx) {
    const cors = parseCors(request, env);
    const url = new URL(request.url);
    const path = url.pathname;
    const ip =
      request.headers.get("CF-Connecting-IP") ||
      request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
      "unknown";

    if (request.method === "OPTIONS") {
      if (!cors.allowed) return new Response(null, { status: 403, headers: cors.headers });
      return new Response(null, { status: 204, headers: cors.headers });
    }

    // Allow GET /api/health & GET /api/resume/current from allowed origins or direct health checks
    const isReadPublic = request.method === "GET" && (path === "/api/health" || path === "/api/resume/current");
    if (!isReadPublic && !cors.allowed) {
      return json({ error: "Forbidden origin." }, 403, cors.headers);
    }

    if (!env.DB) {
      return json({ error: "Database binding not configured." }, 503, cors.headers);
    }

    // Per-IP Cloudflare Rate Limiting on all POST & sensitive routes
    if (request.method === "POST" && env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === "function") {
      const rl = await env.RATE_LIMITER.limit({ key: `portfolio-api:${ip}` });
      if (!rl.success) {
        return json({ error: "Too many requests. Try again shortly." }, 429, {
          ...cors.headers,
          "Retry-After": "60"
        });
      }
    }

    try {
      // ---------------------- GET ROUTES ----------------------
      if (request.method === "GET") {
        if (path === "/api/health") {
          const authConfigured = Boolean(env.OWNER_PASSWORD_HASH && env.OWNER_TOTP_SECRET);
          const notificationsConfigured = Boolean(
            env.NOTIFY_NTFY_TOPIC || env.NOTIFY_WEBHOOK_URL || env.RESEND_API_KEY
          );
          return json(
            {
              ok: true,
              mode: "cloudflare-d1",
              llmConfigured: false,
              authConfigured,
              notificationsConfigured,
              mfaType: "totp"
            },
            200,
            cors.headers
          );
        }

        if (path === "/api/resume/current") {
          const state = await getResumeState(env.DB);
          return json(
            { seeded: true, version: state.versions[state.currentIndex] || null },
            200,
            cors.headers
          );
        }

        if (path === "/api/auth/session") {
          const sess = await verifyBearerSession(request, env.DB);
          if (!sess) return json({ authenticated: false }, 200, cors.headers);
          return json(
            {
              authenticated: true,
              email: sess.email,
              issuedAt: sess.issuedAt,
              expiresAt: sess.expiresAt
            },
            200,
            cors.headers
          );
        }

        if (path === "/api/resume/versions") {
          const sess = await verifyBearerSession(request, env.DB);
          if (!sess) return json({ error: "MFA authentication required." }, 401, cors.headers);
          const state = await getResumeState(env.DB);
          return json(state, 200, cors.headers);
        }

        if (path === "/api/inquiries") {
          const sess = await verifyBearerSession(request, env.DB);
          if (!sess) return json({ error: "MFA authentication required." }, 401, cors.headers);
          const inqRes = await env.DB.prepare("SELECT * FROM inquiries ORDER BY id DESC LIMIT 100").all();
          const statsRes = await env.DB.prepare(
            "SELECT event_type, COUNT(*) AS cnt FROM analytics_events GROUP BY event_type"
          ).all();
          const analytics = {};
          for (const r of statsRes.results || []) analytics[r.event_type] = Number(r.cnt);
          return json({ inquiries: inqRes.results || [], analytics }, 200, cors.headers);
        }

        return json({ error: "Not found." }, 404, cors.headers);
      }

      // ---------------------- POST ROUTES ----------------------
      if (request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405, cors.headers);
      }

      const isAuthRoute = path.startsWith("/api/auth/");
      const parsed = await readBoundedJson(request, isAuthRoute ? MAX_AUTH_BODY_BYTES : MAX_BODY_BYTES);
      if (parsed.error) return json({ error: parsed.error }, parsed.status, cors.headers);
      const body = parsed.body;

      // 1. Stage 2 Credential Verification (Email + PBKDF2 Password)
      if (path === "/api/auth/request-otp") {
        if (!env.OWNER_PASSWORD_HASH || !env.OWNER_TOTP_SECRET) {
          return json({ error: "Server MFA secrets are not configured." }, 503, cors.headers);
        }
        const lock = await checkLockout(env.DB, ip);
        if (lock.locked) {
          return json(
            { error: `Too many failed attempts. Try again in ${Math.ceil(lock.retrySeconds / 60)} minute(s).` },
            429,
            { ...cors.headers, "Retry-After": String(lock.retrySeconds) }
          );
        }

        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const emailOk = await timingSafeStringEqual(email, AUTHORIZED_EMAIL);
        const passOk = await verifyPasswordPbkdf2(password, env.OWNER_PASSWORD_HASH);
        if (!emailOk || !passOk) {
          await recordFailure(env.DB, ip);
          return json({ error: "Invalid email or password. Access denied." }, 403, cors.headers);
        }

        return json({ ok: true, delivery: "totp", mfaType: "totp" }, 200, cors.headers);
      }

      // 2. Stage 3 Full TOTP Login (Re-verifies Credentials + RFC 6238 6-Digit Authenticator Code)
      if (path === "/api/auth/verify-otp") {
        if (!env.OWNER_PASSWORD_HASH || !env.OWNER_TOTP_SECRET) {
          return json({ error: "Server MFA secrets are not configured." }, 503, cors.headers);
        }
        const lock = await checkLockout(env.DB, ip);
        if (lock.locked) {
          return json(
            { error: `Account temporarily locked. Try again in ${Math.ceil(lock.retrySeconds / 60)} minute(s).` },
            429,
            { ...cors.headers, "Retry-After": String(lock.retrySeconds) }
          );
        }

        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const code = String(body.otp || "").replace(/\s+/g, "");

        const emailOk = await timingSafeStringEqual(email, AUTHORIZED_EMAIL);
        const passOk = await verifyPasswordPbkdf2(password, env.OWNER_PASSWORD_HASH);
        if (!emailOk || !passOk) {
          await recordFailure(env.DB, ip);
          return json({ error: "Invalid credentials." }, 403, cors.headers);
        }

        if (!/^\d{6}$/.test(code)) {
          return json({ error: "Enter the 6-digit code from your authenticator app." }, 400, cors.headers);
        }

        const totp = await verifyTotp(code, env.OWNER_TOTP_SECRET);
        if (!totp.valid) {
          await recordFailure(env.DB, ip);
          return json({ error: "Invalid 6-digit authenticator code." }, 403, cors.headers);
        }

        // Prevent TOTP code replay within the same 30-second step
        const replayRow = await env.DB.prepare("SELECT last_step FROM totp_replay WHERE email = ?")
          .bind(AUTHORIZED_EMAIL)
          .first();
        if (replayRow && Number(replayRow.last_step) >= totp.step) {
          return json(
            { error: "This 6-digit code was already used. Wait for the next code in your authenticator app." },
            403,
            cors.headers
          );
        }

        await env.DB.prepare(
          `INSERT INTO totp_replay (email, last_step) VALUES (?, ?)
           ON CONFLICT(email) DO UPDATE SET last_step = excluded.last_step`
        )
          .bind(AUTHORIZED_EMAIL, totp.step)
          .run();

        // Issue 32-byte CSPRNG session token stored as SHA-256 hash in D1
        const tokenBytes = new Uint8Array(32);
        crypto.getRandomValues(tokenBytes);
        const rawToken = bytesToBase64Url(tokenBytes);
        const tokenHash = await sha256Hex(rawToken);
        const now = Date.now();
        const expiresAt = now + SESSION_TTL_MS;

        await env.DB.prepare(
          "INSERT INTO auth_sessions (token_hash, email, issued_at, expires_at) VALUES (?, ?, ?, ?)"
        )
          .bind(tokenHash, AUTHORIZED_EMAIL, now, expiresAt)
          .run();

        // Background cleanup of expired sessions & failed lockouts
        const cleanup = (async () => {
          await env.DB.prepare("DELETE FROM auth_sessions WHERE expires_at <= ?").bind(now).run();
          await clearFailures(env.DB, ip);
        })();
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(cleanup);
        else await cleanup;

        return json(
          {
            ok: true,
            token: rawToken,
            email: AUTHORIZED_EMAIL,
            issuedAt: now,
            expiresAt
          },
          200,
          cors.headers
        );
      }

      // 3. Logout / Revoke Session
      if (path === "/api/auth/logout") {
        const sess = await verifyBearerSession(request, env.DB);
        if (sess) {
          await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(sess.tokenHash).run();
        }
        return json({ ok: true }, 200, cors.headers);
      }

      // 4. Save New Resume Version (Auth Required + Server-Side Sanitization)
      if (path === "/api/resume/versions") {
        const sess = await verifyBearerSession(request, env.DB);
        if (!sess) return json({ error: "MFA authentication required." }, 401, cors.headers);

        const cleanHtml = sanitizeResumeHtml(body.html || "");
        if (!cleanHtml) return json({ error: "Resume content cannot be empty." }, 400, cors.headers);

        const labelInput = String(body.label || "").trim().slice(0, 48);
        const note = String(body.note || "Saved in Resume Studio").trim().slice(0, 160);
        const settings =
          body.settings && typeof body.settings === "object"
            ? { ...DEFAULT_SETTINGS, ...body.settings }
            : DEFAULT_SETTINGS;

        await ensureSeeded(env.DB);
        const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(version_number), 0) AS m FROM resume_versions").first();
        const nextNum = Number(maxRow?.m || 0) + 1;
        const label = labelInput || `Version ${nextNum}`;

        await env.DB.batch([
          env.DB.prepare("UPDATE resume_versions SET is_active = 0"),
          env.DB.prepare(
            `INSERT INTO resume_versions (version_number, label, note, saved_at, html, settings_json, is_active)
             VALUES (?, ?, ?, ?, ?, ?, 1)`
          ).bind(nextNum, label, note, new Date().toISOString(), cleanHtml, JSON.stringify(settings))
        ]);

        const state = await getResumeState(env.DB);
        return json({ state, version: state.versions[state.currentIndex] }, 201, cors.headers);
      }

      // 5. Rollback / Restore Resume Version (Auth Required)
      if (path === "/api/resume/rollback") {
        const sess = await verifyBearerSession(request, env.DB);
        if (!sess) return json({ error: "MFA authentication required." }, 401, cors.headers);

        const state = await getResumeState(env.DB);
        const versions = state.versions;
        if (!versions.length) return json({ error: "No resume versions found." }, 404, cors.headers);

        let idx;
        if (body.targetIndex === undefined || body.targetIndex === null) {
          if (state.currentIndex <= 0) {
            return json({ error: "Already on Original Resume (v1)." }, 400, cors.headers);
          }
          idx = state.currentIndex - 1;
        } else {
          idx = Number(body.targetIndex);
          if (!Number.isInteger(idx) || idx < 0 || idx >= versions.length) {
            return json({ error: "Invalid targetIndex." }, 400, cors.headers);
          }
        }

        const targetDbId = versions[idx].dbId;
        await env.DB.batch([
          env.DB.prepare("UPDATE resume_versions SET is_active = 0"),
          env.DB.prepare("UPDATE resume_versions SET is_active = 1 WHERE id = ?").bind(targetDbId)
        ]);

        const updated = await getResumeState(env.DB);
        return json(
          { ok: true, state: updated, version: updated.versions[updated.currentIndex] },
          200,
          cors.headers
        );
      }

      // 6. Employer Contact Inquiry Submission (Direct Cloud Inbox)
      if (path === "/api/inquiries") {
        if (String(body.website || "").trim()) {
          return json({ ok: true }, 201, cors.headers); // Honeypot trap
        }
        const name = String(body.name || "").trim().slice(0, 120);
        const company = String(body.company || "").trim().slice(0, 120);
        const email = String(body.email || "").trim().slice(0, 160);
        const subject = String(body.subject || "Portfolio Inquiry").trim().slice(0, 160);
        const message = String(body.message || "").trim().slice(0, 4000);

        if (!name || !email || !message) {
          return json({ error: "Name, email, and message are required." }, 400, cors.headers);
        }
        if (!EMAIL_RE.test(email)) {
          return json({ error: "Please enter a valid email address." }, 400, cors.headers);
        }

        const res = await env.DB.prepare(
          `INSERT INTO inquiries (name, company, email, subject, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(name, company, email, subject, message, new Date().toISOString())
          .run();

        // Dispatch instant non-blocking phone/webhook/email notification to owner
        const alertPromise = notifyOwnerOfInquiry(env, { name, company, email, subject, message });
        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(alertPromise);
        } else {
          await alertPromise;
        }

        return json({ ok: true, id: res.meta?.last_row_id || null }, 201, cors.headers);
      }

      // 6b. Owner-Authenticated Test Notification Trigger
      if (path === "/api/notifications/test") {
        const sess = await verifyBearerSession(request, env.DB);
        if (!sess) return json({ error: "MFA authentication required." }, 401, cors.headers);
        const sentCount = await notifyOwnerOfInquiry(env, {
          name: "Test Recruiter Alert",
          company: "Resume Studio",
          email: AUTHORIZED_EMAIL,
          subject: "Instant Notification Verification",
          message: "Success! Your phone will now receive instant alerts whenever a Canadian employer submits your Contact Form."
        });
        if (!sentCount) {
          return json({ ok: false, error: "No notification channel secret configured." }, 400, cors.headers);
        }
        return json({ ok: true, channelsNotified: sentCount }, 200, cors.headers);
      }

      // 7. Privacy-Friendly Analytics
      if (path === "/api/analytics") {
        const ev = String(body.event || "").replace(/[^a-zA-Z0-9_:-]/g, "").slice(0, 48);
        const detail = String(body.detail || "").slice(0, 120);
        if (ev) {
          await env.DB.prepare(
            "INSERT INTO analytics_events (event_type, detail, created_at) VALUES (?, ?, ?)"
          )
            .bind(ev, detail, new Date().toISOString())
            .run();
        }
        return json({ ok: true }, 200, cors.headers);
      }

      return json({ error: "API endpoint not found." }, 404, cors.headers);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "portfolio_api_error",
          path,
          error: err instanceof Error ? err.message : String(err)
        })
      );
      return json({ error: "Internal server error." }, 500, cors.headers);
    }
  }
};
