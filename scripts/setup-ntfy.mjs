#!/usr/bin/env node
/**
 * ============================================================================
 * OFFLINE NTFY PHONE-ALERT PROVISIONING SCRIPT
 * ============================================================================
 * Generates a private, high-entropy 128-bit ntfy.sh topic for instant phone
 * push notifications whenever an employer submits the Contact Form.
 *
 * - Writes gitignored `.ntfy-setup.local.html` with an offline SVG QR code
 *   (`https://ntfy.sh/<topic>`) + 1-click Copy Topic button.
 * - Never prints the private topic string to stdout.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { encodeQrMatrix, qrMatrixToSvg } from "./setup-mfa.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

export function generatePrivateNtfyTopic() {
  return `ajr-inbox-${crypto.randomBytes(16).toString("hex")}`;
}

function buildNtfySetupHtml(topic) {
  const subscribeUrl = `https://ntfy.sh/${topic}`;
  const matrix = encodeQrMatrix(subscribeUrl);
  const qrSvg = qrMatrixToSvg(matrix, 4);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Employer Inbox — Instant Phone Alerts Setup (Local Only)</title>
  <style>
    body {
      margin: 0; padding: 32px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
      background: #0b1120; color: #e2e8f0; line-height: 1.55;
    }
    .card {
      max-width: 660px; margin: 0 auto;
      background: #111827; border: 1px solid #1f2937; border-radius: 16px;
      padding: 28px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
    }
    .warn {
      background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.4);
      color: #fde68a; padding: 12px 14px; border-radius: 10px; font-size: 0.9rem;
      margin-bottom: 20px;
    }
    h1 { margin: 0 0 6px; font-size: 1.4rem; color: #f8fafc; }
    h2 { margin: 22px 0 8px; font-size: 1.02rem; color: #93c5fd; }
    p, li { color: #cbd5e1; font-size: 0.93rem; }
    .qr-wrap {
      display: flex; flex-direction: column; align-items: center; gap: 10px;
      background: #0f172a; border: 1px solid #1e293b; border-radius: 14px;
      padding: 20px; margin: 14px 0;
    }
    .qr-wrap svg { border-radius: 10px; }
    .secret-box {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: #0f172a; border: 1px solid #334155; border-radius: 10px;
      padding: 12px 14px; font-family: "JetBrains Mono", Consolas, monospace;
      font-size: 0.92rem; color: #f8fafc; word-break: break-all;
    }
    button {
      background: #2563eb; color: #ffffff; border: 0; border-radius: 8px;
      padding: 8px 14px; font-weight: 600; cursor: pointer; font-size: 0.85rem;
      white-space: nowrap;
    }
    button:hover { background: #1d4ed8; }
    a { color: #60a5fa; }
    code { background: #1e293b; padding: 2px 6px; border-radius: 5px; }
  </style>
</head>
<body>
  <main class="card">
    <div class="warn">
      <strong>PRIVATE LOCAL FILE — NEVER SHARE OR COMMIT TO GIT.</strong><br />
      Anyone with this secret topic name can read alerts sent to it. Delete <code>.ntfy-setup.local.html</code> after subscribing on your phone.
    </div>

    <h1>Instant Employer Inbox Phone Alerts (ntfy)</h1>
    <p>Whenever a Canadian recruiter or employer submits your portfolio Contact Form, your Cloudflare Worker pushes an instant high-priority notification straight to your phone.</p>

    <h2>Step 1 — Install the free <strong>ntfy</strong> app on your phone</h2>
    <ul>
      <li><strong>Android:</strong> Install <em>ntfy</em> from Google Play (or F-Droid)</li>
      <li><strong>iPhone:</strong> Install <em>ntfy</em> from the Apple App Store</li>
      <li><strong>Desktop browser:</strong> You can also open <a href="${subscribeUrl}" target="_blank" rel="noopener noreferrer">your private web channel</a> and click Enable Notifications.</li>
    </ul>

    <h2>Step 2 — Subscribe to Your Private Topic</h2>
    <div class="qr-wrap">
      ${qrSvg}
      <small style="color:#94a3b8;">Scan with your phone camera or tap "+" in the ntfy app and paste the topic below</small>
    </div>

    <div class="secret-box">
      <span id="ntfy-topic">${topic}</span>
      <button type="button" id="copy-topic">Copy Topic</button>
    </div>

    <h2>Step 3 — Test &amp; Delete This File</h2>
    <ol>
      <li>Open your portfolio's <strong>Edit Resume → Inbox</strong> drawer and click <strong>Send Test Phone Alert</strong> (or submit a test Contact Form message).</li>
      <li>Confirm the push notification buzzes on your phone, then delete <code>.ntfy-setup.local.html</code>.</li>
    </ol>
  </main>

  <script>
    (function () {
      const btn = document.getElementById("copy-topic");
      btn.onclick = async () => {
        const text = document.getElementById("ntfy-topic").textContent.trim();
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
          setTimeout(() => { btn.textContent = "Copy Topic"; }, 2000);
        } catch {
          btn.textContent = "Select & Ctrl+C";
        }
      };
    })();
  </script>
</body>
</html>
`;
}

function runCli() {
  const topic = generatePrivateNtfyTopic();
  const setupHtmlPath = path.join(rootDir, ".ntfy-setup.local.html");
  fs.writeFileSync(setupHtmlPath, buildNtfySetupHtml(topic), "utf8");

  const stagingIdx = process.argv.indexOf("--write-staging");
  if (stagingIdx >= 0 && process.argv[stagingIdx + 1]) {
    const stagingPath = path.resolve(process.argv[stagingIdx + 1]);
    fs.mkdirSync(path.dirname(stagingPath), { recursive: true });
    fs.writeFileSync(stagingPath, JSON.stringify({ NOTIFY_NTFY_TOPIC: topic }), "utf8");
  }

  console.log("ntfy phone-alert provisioning complete (no secret topic printed):");
  console.log(`  - Offline setup page created (${setupHtmlPath})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  runCli();
}
