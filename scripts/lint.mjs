#!/usr/bin/env node
/**
 * Zero-dependency static code quality, accessibility, and syntax linter.
 * Validates:
 *   1. JSON files (`data/profile.json`, `manifest.webmanifest`, `package.json`)
 *   2. HTML quality (`alt`, `width`/`height` on `<img>`, no `frameborder`, no inline `style=`,
 *      no duplicate IDs, no public "Template" placeholders, trailing newline)
 *   3. JavaScript syntax (`node --check` on all `.js`/`.mjs` files + no `document.execCommand`/`window.find`)
 *   4. Python syntax (`python -m py_compile` on `backend/server.py`, `projects/dns_resolver.py`, `tests/test_backend.py`)
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const errors = [];

function check(cond, msg) {
  if (!cond) errors.push(msg);
}

// 1. JSON validation
for (const rel of ["data/profile.json", "manifest.webmanifest", "package.json", ".prettierrc", ".htmlhintrc"]) {
  const full = path.join(rootDir, rel);
  try {
    JSON.parse(fs.readFileSync(full, "utf8"));
  } catch (err) {
    errors.push(`Invalid JSON in ${rel}: ${err.message}`);
  }
}

// 2. HTML checks
const htmlFiles = ["index.html", "francophone-mobility.html", "resume-editor.html"];
for (const rel of htmlFiles) {
  const content = fs.readFileSync(path.join(rootDir, rel), "utf8");
  check(content.endsWith("\n"), `${rel}: missing trailing newline at EOF`);
  check(!/\bframeborder\s*=/i.test(content), `${rel}: deprecated frameborder attribute found`);
  check(!/\sstyle\s*=\s*["']/i.test(content), `${rel}: inline style="" attribute found`);

  if (rel !== "resume-editor.html") {
    check(!/Screenshot Template|Repo Link Template|Add in js\/profile-config\.js/i.test(content), `${rel}: unfinished Template placeholder text visible`);
    check(/<link[^>]+rel="canonical"/i.test(content), `${rel}: missing canonical link`);
    check(/<meta[^>]+property="og:image"/i.test(content), `${rel}: missing og:image meta tag`);
    check(/<meta[^>]+name="twitter:card"/i.test(content), `${rel}: missing twitter:card meta tag`);
  }

  // Check every <img> has alt, width, height
  const imgTags = content.match(/<img\b[^>]*>/gi) || [];
  for (const tag of imgTags) {
    check(/\balt\s*=/i.test(tag), `${rel}: <img> missing alt attribute: ${tag.slice(0, 90)}`);
    check(/\bwidth\s*=/i.test(tag) && /\bheight\s*=/i.test(tag), `${rel}: <img> missing width/height (CLS): ${tag.slice(0, 90)}`);
  }

  // Duplicate ID check
  const ids = new Set();
  for (const m of content.matchAll(/\bid="([^"]+)"/g)) {
    check(!ids.has(m[1]), `${rel}: duplicate id="${m[1]}"`);
    ids.add(m[1]);
  }
}

// 3. JavaScript syntax & deprecated API checks
function collectJs(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", ".git"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJs(full));
    else if (/\.(js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

for (const jsFile of collectJs(rootDir)) {
  const rel = path.relative(rootDir, jsFile);
  try {
    execFileSync(process.execPath, ["--check", jsFile], { stdio: "pipe" });
  } catch (err) {
    errors.push(`JS syntax error in ${rel}: ${err.stderr?.toString() || err.message}`);
  }
  if (!rel.startsWith("tests") && !rel.startsWith("scripts")) {
    const src = fs.readFileSync(jsFile, "utf8");
    check(!/document\.execCommand\s*\(/.test(src), `${rel}: deprecated document.execCommand() found`);
    check(!/window\.find\s*\(/.test(src), `${rel}: non-standard window.find() found`);
    check(!/EXPECTED_PASSWORD_HASH|DEFAULT_PASSWORD_HASH/.test(src), `${rel}: hardcoded password hash found`);
  }
}

// 4. CSS trailing newline & dead browser modal check
for (const rel of ["styles.css", "resume-editor.css", "css/tokens.css"]) {
  const css = fs.readFileSync(path.join(rootDir, rel), "utf8");
  check(css.endsWith("\n"), `${rel}: missing trailing newline at EOF`);
  check(!/\.claire-browser-/.test(css), `${rel}: dead internal-browser CSS selector found`);
  check(/@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(css) || rel === "css/tokens.css", `${rel}: missing prefers-reduced-motion media query`);
}

// 5. Python compile check
for (const rel of ["backend/server.py", "projects/dns_resolver.py", "tests/test_backend.py"]) {
  const full = path.join(rootDir, rel);
  if (!fs.existsSync(full)) continue;
  try {
    execFileSync("python", ["-m", "py_compile", full], { stdio: "pipe" });
  } catch (err) {
    errors.push(`Python syntax error in ${rel}: ${err.stderr?.toString() || err.message}`);
  }
}

if (errors.length) {
  console.error(`Lint FAILED with ${errors.length} issue(s):\n` + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}

console.log("Lint PASSED: HTML, CSS, JS, JSON, and Python checks are all green.");
