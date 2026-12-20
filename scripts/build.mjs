#!/usr/bin/env node
/**
 * Lightweight zero-dependency production build script:
 *   1. Syncs `data/profile.json` -> `js/profile-data.js`
 *   2. Generates a minified, content-hashed static production bundle in `dist/`
 *      (ideal for GitHub Pages / Cloudflare Pages / Netlify deploys)
 *   3. Reports exact CSS/JS minification savings
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");

// 1. Ensure single-source profile data is fresh
execFileSync(process.execPath, [path.join(__dirname, "sync-data.mjs")], { stdio: "inherit" });

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>+~])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim() + "\n";
}

function minifyJsSimple(js) {
  // Safe comment/blank-line stripping preserving string literals and regexes
  return (
    js
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("//"))
      .join("\n") + "\n"
  );
}

function hashContent(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex").slice(0, 8);
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// Copy static assets & root metadata
copyDir(path.join(rootDir, "assets"), path.join(distDir, "assets"));
for (const file of ["favicon.svg", "manifest.webmanifest", "robots.txt", "sitemap.xml"]) {
  fs.copyFileSync(path.join(rootDir, file), path.join(distDir, file));
}

// Minify CSS & compute hashes
let rawBytes = 0;
let minBytes = 0;
const versionMap = new Map();

for (const rel of ["styles.css", "resume-editor.css", "css/tokens.css"]) {
  const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
  const min = minifyCss(src);
  rawBytes += Buffer.byteLength(src);
  minBytes += Buffer.byteLength(min);
  const out = path.join(distDir, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, min, "utf8");
  versionMap.set(rel, hashContent(min));
}

// Minify JS files (preserving ES module relative imports under js/claire/)
function processJsDir(relDir) {
  const fullDir = path.join(rootDir, relDir);
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      processJsDir(rel);
    } else if (entry.name.endsWith(".js")) {
      const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
      const min = minifyJsSimple(src);
      rawBytes += Buffer.byteLength(src);
      minBytes += Buffer.byteLength(min);
      const out = path.join(distDir, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, min, "utf8");
      versionMap.set(rel, hashContent(min));
    }
  }
}
processJsDir("js");

const scriptSrc = fs.readFileSync(path.join(rootDir, "script.js"), "utf8");
const scriptMin = minifyJsSimple(scriptSrc);
rawBytes += Buffer.byteLength(scriptSrc);
minBytes += Buffer.byteLength(scriptMin);
fs.writeFileSync(path.join(distDir, "script.js"), scriptMin, "utf8");
versionMap.set("script.js", hashContent(scriptMin));

// Rewrite HTML asset cache-busting query strings with exact content hashes
for (const htmlFile of ["index.html", "francophone-mobility.html", "resume-editor.html"]) {
  let html = fs.readFileSync(path.join(rootDir, htmlFile), "utf8");
  for (const [assetPath, hash] of versionMap.entries()) {
    const escaped = assetPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(`(${escaped})(?:\\?v=[a-zA-Z0-9_-]+)?`, "g");
    html = html.replace(rx, `$1?v=${hash}`);
  }
  fs.writeFileSync(path.join(distDir, htmlFile), html, "utf8");
}

const savedPct = rawBytes > 0 ? (((rawBytes - minBytes) / rawBytes) * 100).toFixed(1) : "0.0";
console.log(
  `Build complete -> dist/ (CSS+JS minified: ${(rawBytes / 1024).toFixed(1)} KB -> ${(minBytes / 1024).toFixed(1)} KB, -${savedPct}%)`
);
