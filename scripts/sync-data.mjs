#!/usr/bin/env node
/**
 * Syncs the single source of truth `data/profile.json` into `js/profile-data.js`
 * so static HTML pages can read candidate facts synchronously with zero FOUC
 * or fetch race conditions (even on GitHub Pages or local file previews).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const jsonPath = path.join(rootDir, "data", "profile.json");
const outPath = path.join(rootDir, "js", "profile-data.js");

const raw = fs.readFileSync(jsonPath, "utf8");
const parsed = JSON.parse(raw);

const banner = `/**
 * AUTO-GENERATED FROM data/profile.json — DO NOT EDIT DIRECTLY.
 * Run \`npm run sync-data\` after updating data/profile.json.
 */
window.PROFILE_DATA = ${JSON.stringify(parsed, null, 2)};
`;

fs.writeFileSync(outPath, banner, "utf8");
console.log(`Synced ${path.relative(rootDir, jsonPath)} -> ${path.relative(rootDir, outPath)}`);
