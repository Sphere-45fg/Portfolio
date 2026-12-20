#!/usr/bin/env node
/**
 * ============================================================================
 * INTERACTIVE PASSWORD UPDATER (CLOUDFLARE WORKER + LOCAL .env)
 * ============================================================================
 * Lets Asiimwe Jordan Reign change the Resume Studio password at any time:
 *   1. Prompts interactively with masked terminal input (never visible in shell history)
 *   2. Updates local `.env` (`REIGN_ADMIN_PASSWORD_HASH` via scrypt)
 *   3. Uploads `OWNER_PASSWORD_HASH` (PBKDF2-SHA256) to Cloudflare Worker via stdin
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { hashPasswordPbkdf2, hashPasswordScrypt } from "./setup-mfa.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function askHidden(promptText) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true
    });
    const origWrite = rl._writeToOutput;
    let muted = false;
    rl._writeToOutput = function writeMasked(str) {
      if (muted) {
        if (str === "\r\n" || str === "\n" || str === "\r") origWrite.call(this, "\n");
      } else {
        origWrite.call(this, str);
      }
    };
    process.stdout.write(promptText);
    muted = true;
    rl.question("", (answer) => {
      muted = false;
      rl.close();
      resolve(answer);
    });
  });
}

function updateLocalEnvHash(scryptHash) {
  const envPath = path.join(rootDir, ".env");
  const lines = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, "utf8").split(/\r?\n/)
    : ["# Local Portfolio Backend Environment (NEVER commit this file)", "PORT=8000"];
  const idx = lines.findIndex((l) => l.startsWith("REIGN_ADMIN_PASSWORD_HASH="));
  const entry = `REIGN_ADMIN_PASSWORD_HASH=${scryptHash}`;
  if (idx >= 0) lines[idx] = entry;
  else lines.push(entry);
  fs.writeFileSync(envPath, lines.filter((l, i, arr) => i < arr.length - 1 || l !== "").join("\n") + "\n", "utf8");
}

async function main() {
  console.log("\n=== Resume Studio Password Update (Cloudflare + Localhost) ===\n");
  const pw1 = await askHidden("Enter new password (min 10 chars): ");
  if (!pw1 || pw1.length < 10) {
    console.error("Error: Password must be at least 10 characters.");
    process.exit(1);
  }
  const pw2 = await askHidden("Confirm new password: ");
  if (pw1 !== pw2) {
    console.error("Error: Passwords do not match.");
    process.exit(1);
  }

  const scryptHash = hashPasswordScrypt(pw1);
  const pbkdf2Hash = hashPasswordPbkdf2(pw1);

  updateLocalEnvHash(scryptHash);
  console.log("✓ Updated local .env (REIGN_ADMIN_PASSWORD_HASH).");

  console.log("Uploading OWNER_PASSWORD_HASH to Cloudflare Worker (portfolio-api)...");
  const res = spawnSync(
    "npx --yes wrangler secret put OWNER_PASSWORD_HASH --config api/portfolio-api-wrangler.jsonc",
    {
      cwd: rootDir,
      input: `${pbkdf2Hash}\n`,
      shell: true,
      stdio: ["pipe", "inherit", "inherit"]
    }
  );

  if (res.status !== 0) {
    console.error("Warning: Could not upload to Cloudflare Worker. Ensure you are logged in (`npx wrangler login`) and retry.");
    process.exit(res.status || 1);
  }

  console.log("\n✓ Resume Studio password updated on BOTH Cloudflare (GitHub Pages) and localhost!");
}

main();
