#!/usr/bin/env node
/**
 * ============================================================================
 * OFFLINE MFA & PASSWORD PROVISIONING SCRIPT (ZERO EXTERNAL NETWORK CALLS)
 * ============================================================================
 * Generates:
 *   1. Cryptographically random 160-bit Base32 RFC 6238 TOTP secret
 *   2. Strong initial random passphrase (never logged to stdout)
 *   3. PBKDF2-SHA256 hash (100,000 iterations) for Cloudflare Worker `OWNER_PASSWORD_HASH`
 *   4. scrypt hash (N=16384, r=8, p=1) for local Python backend `REIGN_ADMIN_PASSWORD_HASH`
 *   5. Local gitignored `.env` for localhost Python backend
 *   6. Local gitignored `.mfa-setup.local.html` with a 100% offline ISO/IEC 18004
 *      vector SVG QR code + manual key + temporary password
 *
 * Security: Never prints plaintext secrets or passwords to stdout/stderr.
 * Pass `--keep-existing` to reuse existing `.env` values if present.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const OWNER_EMAIL = "kimsoft132@gmail.com";
const ISSUER = "Resume Studio";
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/* --------------------------------------------------------------------------
   1. CRYPTO HELPERS (BASE32 TOTP, PBKDF2 FOR CLOUDFLARE, SCRYPT FOR PYTHON)
   -------------------------------------------------------------------------- */
export function generateBase32Secret(byteLen = 20) {
  const bytes = crypto.randomBytes(byteLen);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function generateStrongPassphrase() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const pick = (len) => {
    const buf = crypto.randomBytes(len);
    let s = "";
    for (let i = 0; i < len; i += 1) s += alphabet[buf[i] % alphabet.length];
    return s;
  };
  return `Reign-${pick(5)}-${pick(5)}-${pick(5)}!`;
}

export function hashPasswordPbkdf2(password) {
  const iterations = 100000;
  const salt = crypto.randomBytes(16);
  const dk = crypto.pbkdf2Sync(password, salt, iterations, 32, "sha256");
  return `pbkdf2_sha256$${iterations}$${salt.toString("hex")}$${dk.toString("hex")}`;
}

export function hashPasswordScrypt(password) {
  const N = 16384;
  const r = 8;
  const p = 1;
  const salt = crypto.randomBytes(16);
  const dk = crypto.scryptSync(password, salt, 64, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString("hex")}$${dk.toString("hex")}`;
}

/* --------------------------------------------------------------------------
   2. PURE-JS ISO/IEC 18004 QR CODE ENCODER (VERSIONS 1-10, ECC-M, BYTE MODE)
   -------------------------------------------------------------------------- */
const ECC_M_TABLE = {
  1: [26, 10, 1, 16, 0, 0],
  2: [44, 16, 1, 28, 0, 0],
  3: [70, 26, 1, 44, 0, 0],
  4: [100, 18, 2, 32, 0, 0],
  5: [134, 24, 2, 43, 0, 0],
  6: [172, 16, 4, 27, 0, 0],
  7: [196, 18, 4, 31, 0, 0],
  8: [242, 22, 2, 38, 2, 39],
  9: [292, 22, 3, 36, 2, 37],
  10: [346, 26, 4, 43, 1, 44]
};

const ALIGNMENT_CENTERS = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50]
};

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    for (let j = 0; j < ecLen; j += 1) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return Array.from(rem);
}

function computeFormatBits(mask) {
  // ECC Level M = 00
  const data = (0b00 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version) {
  let rem = version << 12;
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

export function encodeQrMatrix(text) {
  const bytes = Array.from(Buffer.from(text, "utf8"));
  let version = 0;
  for (let v = 1; v <= 10; v += 1) {
    const [, , g1b, g1d, g2b, g2d] = ECC_M_TABLE[v];
    const totalDataCW = g1b * g1d + g2b * g2d;
    const countBits = v <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + bytes.length * 8;
    if (neededBits <= totalDataCW * 8) {
      version = v;
      break;
    }
  }
  if (!version) throw new Error("QR payload exceeds version 10 ECC-M capacity");

  const [, ecPerBlock, g1b, g1d, g2b, g2d] = ECC_M_TABLE[version];
  const totalDataCW = g1b * g1d + g2b * g2d;
  const countBits = version <= 9 ? 8 : 16;

  // Build data bit stream: mode (0100 = Byte), length, payload, terminator, padding
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, countBits);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = totalDataCW * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCW = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i + j];
    dataCW.push(b);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCW.length < totalDataCW) {
    dataCW.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  // Split into RS blocks and interleave
  const blocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < g1b; i += 1) {
    const slice = dataCW.slice(offset, offset + g1d);
    offset += g1d;
    blocks.push(slice);
    ecBlocks.push(rsRemainder(slice, ecPerBlock));
  }
  for (let i = 0; i < g2b; i += 1) {
    const slice = dataCW.slice(offset, offset + g2d);
    offset += g2d;
    blocks.push(slice);
    ecBlocks.push(rsRemainder(slice, ecPerBlock));
  }

  const finalBytes = [];
  const maxBlockLen = Math.max(g1d, g2d);
  for (let i = 0; i < maxBlockLen; i += 1) {
    for (const blk of blocks) {
      if (i < blk.length) finalBytes.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const ec of ecBlocks) finalBytes.push(ec[i]);
  }

  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, val) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = val ? 1 : 0;
    isFunc[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = tr + dr;
        const c = tc + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (onBorder || inCenter) ? 1 : 0);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0 ? 1 : 0);
    setFunc(i, 6, i % 2 === 0 ? 1 : 0);
  }

  // Alignment patterns (skip only the 3 corners overlapping the finder patterns)
  const centers = ALIGNMENT_CENTERS[version];
  const lastCenter = centers[centers.length - 1];
  for (const r of centers) {
    for (const c of centers) {
      if ((r === 6 && c === 6) || (r === 6 && c === lastCenter) || (r === lastCenter && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r + dr, c + dc, dist !== 1 ? 1 : 0);
        }
      }
    }
  }

  // Reserve format info & dark module
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      setFunc(8, i, 0);
      setFunc(i, 8, 0);
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    setFunc(8, i, 0);
    setFunc(i, 8, 0);
  }
  setFunc(size - 8, 8, 1);

  // Version info for v >= 7
  if (version >= 7) {
    const vBits = computeVersionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = (vBits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits in zigzag columns
  const allBits = [];
  for (const b of finalBytes) {
    for (let i = 7; i >= 0; i -= 1) allBits.push((b >>> i) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (!isFunc[r][c]) {
          grid[r][c] = bitIdx < allBits.length ? allBits[bitIdx] : 0;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }

  // Apply Mask 0 ((r + c) % 2 === 0) and write format info — choose lowest penalty across all 8 masks
  const maskFns = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  const writeFormat = (mat, mask) => {
    const fBits = computeFormatBits(mask);
    // Bit 14 = MSB, Bit 0 = LSB
    const getBit = (idx) => (fBits >>> (14 - idx)) & 1;
    // Around top-left
    const tlCoords = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    for (let i = 0; i < 15; i += 1) {
      const [r, c] = tlCoords[i];
      mat[r][c] = getBit(i);
    }
    // Split bottom-left (bits 0..6 from bottom upward) & top-right (bits 7..14 left to right)
    for (let i = 0; i < 7; i += 1) {
      mat[size - 1 - i][8] = getBit(i);
    }
    for (let i = 0; i < 8; i += 1) {
      mat[8][size - 8 + i] = getBit(7 + i);
    }
  };

  const scoreMatrix = (mat) => {
    let penalty = 0;
    // Rule 1: 5+ consecutive same-color modules
    for (let r = 0; r < size; r += 1) {
      let run = 1;
      for (let c = 1; c < size; c += 1) {
        if (mat[r][c] === mat[r][c - 1]) {
          run += 1;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    for (let c = 0; c < size; c += 1) {
      let run = 1;
      for (let r = 1; r < size; r += 1) {
        if (mat[r][c] === mat[r - 1][c]) {
          run += 1;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) penalty += 3;
      }
    }
    return penalty;
  };

  let bestMat = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m += 1) {
    const candidate = grid.map((row) => new Uint8Array(row));
    const fn = maskFns[m];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isFunc[r][c] && fn(r, c)) candidate[r][c] ^= 1;
      }
    }
    writeFormat(candidate, m);
    const sc = scoreMatrix(candidate);
    if (sc < bestScore) {
      bestScore = sc;
      bestMat = candidate;
    }
  }

  return bestMat;
}

export function qrMatrixToSvg(matrix, quietZone = 4) {
  const n = matrix.length;
  const total = n + quietZone * 2;
  const parts = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c]) {
        parts.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="260" height="260" role="img" aria-label="Authenticator App TOTP QR Code" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${parts.join("")}" fill="#0f172a"/></svg>`;
}

/* --------------------------------------------------------------------------
   3. WRITE LOCAL .env & .mfa-setup.local.html (AND STAGING FILE FOR WRANGLER)
   -------------------------------------------------------------------------- */
function groupBase32(secret) {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

function buildSetupHtml({ qrSvg, totpSecret, initialPassword, otpauthUri }) {
  const grouped = groupBase32(totpSecret);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Resume Studio — Private MFA Setup (Local Only)</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      margin: 0; padding: 32px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
      background: #0b1120; color: #e2e8f0; line-height: 1.55;
    }
    .card {
      max-width: 680px; margin: 0 auto;
      background: #111827; border: 1px solid #1f2937; border-radius: 16px;
      padding: 28px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
    }
    .warn {
      background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4);
      color: #fecaca; padding: 12px 14px; border-radius: 10px; font-size: 0.9rem;
      margin-bottom: 20px;
    }
    h1 { margin: 0 0 6px; font-size: 1.45rem; color: #f8fafc; }
    h2 { margin: 24px 0 8px; font-size: 1.05rem; color: #93c5fd; }
    p { margin: 0 0 12px; color: #cbd5e1; font-size: 0.94rem; }
    .qr-wrap {
      display: flex; flex-direction: column; align-items: center; gap: 12px;
      background: #0f172a; border: 1px solid #1e293b; border-radius: 14px;
      padding: 20px; margin: 14px 0;
    }
    .qr-wrap svg { border-radius: 10px; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35); }
    .secret-box {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: #0f172a; border: 1px solid #334155; border-radius: 10px;
      padding: 12px 14px; font-family: "JetBrains Mono", Consolas, monospace;
      font-size: 0.96rem; color: #f8fafc; word-break: break-all;
    }
    button {
      background: #2563eb; color: #ffffff; border: 0; border-radius: 8px;
      padding: 8px 14px; font-weight: 600; cursor: pointer; font-size: 0.85rem;
      white-space: nowrap;
    }
    button:hover { background: #1d4ed8; }
    .totp-live {
      display: flex; align-items: center; justify-content: space-between;
      background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35);
      border-radius: 10px; padding: 12px 16px; margin-top: 12px;
    }
    .totp-code {
      font-family: "JetBrains Mono", Consolas, monospace;
      font-size: 1.5rem; font-weight: 700; letter-spacing: 0.2em; color: #6ee7b7;
    }
    code {
      background: #1e293b; padding: 2px 6px; border-radius: 5px;
      font-family: "JetBrains Mono", Consolas, monospace; font-size: 0.88em;
    }
    ol { padding-left: 20px; color: #cbd5e1; font-size: 0.92rem; }
    li { margin-bottom: 6px; }
  </style>
</head>
<body>
  <main class="card">
    <div class="warn">
      <strong>PRIVATE LOCAL FILE — NEVER SHARE OR COMMIT TO GIT.</strong><br />
      This file is gitignored (<code>.mfa-setup.local.html</code>) and generated 100% offline on your computer.
      Delete this file after scanning the QR code into your Authenticator App and saving your password.
    </div>

    <h1>Resume Studio — Authenticator App Setup</h1>
    <p>Account: <strong>${OWNER_EMAIL}</strong> · Live API: <code>https://portfolio-api.kimsoft132.workers.dev</code></p>

    <h2>Step 1 — Scan QR Code in Google / Microsoft Authenticator or Authy</h2>
    <div class="qr-wrap">
      ${qrSvg}
      <small style="color:#94a3b8;">Offline SVG QR Code · RFC 6238 TOTP (SHA-1 · 6 digits · 30s)</small>
    </div>

    <p>Prefer manual entry? Add a Time-based (TOTP) account with this secret key:</p>
    <div class="secret-box">
      <span id="totp-key">${grouped}</span>
      <button type="button" id="copy-key">Copy Key</button>
    </div>

    <div class="totp-live">
      <div>
        <div style="font-size:0.82rem;color:#a7f3d0;font-weight:600;">Verify your phone matches this live code:</div>
        <div style="font-size:0.78rem;color:#94a3b8;" id="totp-timer">Refreshing...</div>
      </div>
      <div class="totp-code" id="totp-live-code">------</div>
    </div>

    <h2>Step 2 — Initial Resume Studio Password</h2>
    <p>Use this initial password to sign in right away (works on both GitHub Pages and localhost):</p>
    <div class="secret-box">
      <span id="init-pass">${initialPassword}</span>
      <button type="button" id="copy-pass">Copy Password</button>
    </div>

    <h2>Step 3 — Change to Your Personal Password &amp; Delete This File</h2>
    <ol>
      <li>Whenever you want to pick your own personal password, open a terminal in this project and run: <code>npm run set-password</code> (updates both Cloudflare and local <code>.env</code> automatically).</li>
      <li>Once your Authenticator App shows the same 6-digit code above, <strong>delete <code>.mfa-setup.local.html</code></strong> from your folder.</li>
    </ol>
  </main>

  <script>
    (function () {
      const SECRET_B32 = "${totpSecret}";
      const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

      function base32ToBytes(b32) {
        let bits = 0, val = 0;
        const out = [];
        for (const ch of b32.toUpperCase().replace(/[^A-Z2-7]/g, "")) {
          const idx = ALPHABET.indexOf(ch);
          if (idx < 0) continue;
          val = (val << 5) | idx;
          bits += 5;
          if (bits >= 8) {
            out.push((val >>> (bits - 8)) & 0xff);
            bits -= 8;
          }
        }
        return new Uint8Array(out);
      }

      async function computeTotp() {
        const keyBytes = base32ToBytes(SECRET_B32);
        const nowSec = Math.floor(Date.now() / 1000);
        const counter = Math.floor(nowSec / 30);
        const rem = 30 - (nowSec % 30);

        const buf = new ArrayBuffer(8);
        const view = new DataView(buf);
        view.setUint32(0, Math.floor(counter / 0x100000000), false);
        view.setUint32(4, counter >>> 0, false);

        const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
        const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
        const offset = sig[sig.length - 1] & 0x0f;
        const bin =
          ((sig[offset] & 0x7f) << 24) |
          ((sig[offset + 1] & 0xff) << 16) |
          ((sig[offset + 2] & 0xff) << 8) |
          (sig[offset + 3] & 0xff);
        const code = String(bin % 1000000).padStart(6, "0");

        document.getElementById("totp-live-code").textContent = code.slice(0, 3) + " " + code.slice(3);
        document.getElementById("totp-timer").textContent = "Rotates in " + rem + "s (computed locally in browser)";
      }

      computeTotp();
      setInterval(computeTotp, 1000);

      async function copyText(text, btn) {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
          } else {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
          btn.textContent = "Copied!";
          setTimeout(() => { btn.textContent = btn.dataset.origLabel || "Copy"; }, 2000);
        } catch {
          btn.textContent = "Select & Ctrl+C";
        }
      }

      const copyKeyBtn = document.getElementById("copy-key");
      copyKeyBtn.dataset.origLabel = copyKeyBtn.textContent;
      copyKeyBtn.onclick = () => copyText(SECRET_B32, copyKeyBtn);

      const copyPassBtn = document.getElementById("copy-pass");
      copyPassBtn.dataset.origLabel = copyPassBtn.textContent;
      copyPassBtn.onclick = () => copyText(document.getElementById("init-pass").textContent.trim(), copyPassBtn);
    })();
  </script>
</body>
</html>
`;
}

function runCli() {
  const totpSecret = generateBase32Secret(20);
  const initialPassword = generateStrongPassphrase();
  const cfHash = hashPasswordPbkdf2(initialPassword);
  const localHash = hashPasswordScrypt(initialPassword);

  const label = `${encodeURIComponent(ISSUER)}:${encodeURIComponent(OWNER_EMAIL)}`;
  const otpauthUri = `otpauth://totp/${label}?secret=${totpSecret}&issuer=${encodeURIComponent(ISSUER)}`;
  const matrix = encodeQrMatrix(otpauthUri);
  const qrSvg = qrMatrixToSvg(matrix, 4);

  // Update or create local gitignored .env
  const envPath = path.join(rootDir, ".env");
  const envLines = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, "utf8").split(/\r?\n/)
    : [
        "# Local Portfolio Backend Environment (NEVER commit this file)",
        "PORT=8000"
      ];

  const upsert = (lines, key, val) => {
    const idx = lines.findIndex((l) => l.startsWith(`${key}=`));
    const entry = `${key}=${val}`;
    if (idx >= 0) lines[idx] = entry;
    else lines.push(entry);
  };

  upsert(envLines, "REIGN_ADMIN_PASSWORD_HASH", localHash);
  upsert(envLines, "REIGN_TOTP_SECRET", totpSecret);
  fs.writeFileSync(envPath, envLines.filter((l, i, arr) => i < arr.length - 1 || l !== "").join("\n") + "\n", "utf8");

  // Write local gitignored offline QR setup HTML
  const setupHtmlPath = path.join(rootDir, ".mfa-setup.local.html");
  fs.writeFileSync(setupHtmlPath, buildSetupHtml({ qrSvg, totpSecret, initialPassword, otpauthUri }), "utf8");

  // Write temporary staging JSON inside scratch/ or .wrangler-secrets.tmp (caller uploads & deletes immediately)
  const outStagingIdx = process.argv.indexOf("--write-staging");
  if (outStagingIdx >= 0 && process.argv[outStagingIdx + 1]) {
    const stagingPath = path.resolve(process.argv[outStagingIdx + 1]);
    fs.mkdirSync(path.dirname(stagingPath), { recursive: true });
    fs.writeFileSync(
      stagingPath,
      JSON.stringify({ OWNER_PASSWORD_HASH: cfHash, OWNER_TOTP_SECRET: totpSecret, INITIAL_PASSWORD: initialPassword }),
      "utf8"
    );
  }

  console.log("MFA provisioning complete (no secrets printed):");
  console.log(`  - Local .env updated (${envPath})`);
  console.log(`  - Offline QR setup page created (${setupHtmlPath})`);
  console.log(`  - QR matrix size: ${matrix.length}x${matrix.length} modules`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  runCli();
}
