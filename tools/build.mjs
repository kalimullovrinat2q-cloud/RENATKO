#!/usr/bin/env node
// Builds the RENATKO jinsb source from source/ into docs/ (repo.json, packages/, icons/).
// The format matches jinsb's tools/make_source.py, so the app can add docs/ as a source as is.
//
//   node tools/build.mjs            build into docs/
//   node tools/build.mjs --check    fail if docs/ is not up to date (for CI)
//   node tools/build.mjs --out DIR  build into another folder

import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const check = args.includes("--check");
const outArg = args.indexOf("--out");
const outDir = check
  ? fs.mkdtempSync(path.join(os.tmpdir(), "renatko-build-"))
  : path.resolve(root, outArg >= 0 ? args[outArg + 1] : "docs");

const KINDS = new Set(["switch", "slider", "text", "choice", "note"]);
const INDEX = ["id", "name", "version", "author", "description", "section", "only", "app"];
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const BUNDLE_RE = /^[A-Za-z0-9.-]+$/;

function fail(message) {
  console.error(`build: ${message}`);
  process.exit(1);
}

function readJSON(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    fail(`${path.relative(root, file)}: ${error.message}`);
  }
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function validatePrefs(tweak, prefs) {
  if (!Array.isArray(prefs)) fail(`${tweak}: "prefs" must be an array`);
  const keys = new Set();
  for (const row of prefs) {
    if (!row || typeof row !== "object") fail(`${tweak}: every pref must be an object`);
    if (!KINDS.has(row.kind)) fail(`${tweak}: pref kind must be one of ${[...KINDS].join(", ")}`);
    if (!row.title || typeof row.title !== "string") fail(`${tweak}: every pref needs a "title"`);
    if (row.kind === "note") continue;
    if (!row.key || typeof row.key !== "string") fail(`${tweak}: a ${row.kind} pref needs a "key"`);
    if (keys.has(row.key)) fail(`${tweak}: pref key "${row.key}" is used twice`);
    keys.add(row.key);
    if (row.kind === "slider") {
      const { min, max, step, default: def } = row;
      if (![min, max, step, def].every((n) => typeof n === "number" && Number.isFinite(n))) {
        fail(`${tweak}: slider "${row.key}" needs numeric min, max, step and default`);
      }
      if (max <= min) fail(`${tweak}: slider "${row.key}" needs max > min`);
      if (step <= 0) fail(`${tweak}: slider "${row.key}" needs step > 0`);
    }
    if (row.kind === "switch" && typeof row.default !== "boolean") fail(`${tweak}: switch "${row.key}" needs a boolean default`);
    if (row.kind === "text" && typeof row.default !== "string") fail(`${tweak}: text "${row.key}" needs a string default`);
    if (row.kind === "choice") {
      if (!Array.isArray(row.options) || !row.options.length) fail(`${tweak}: choice "${row.key}" needs options`);
      if (!row.options.includes(row.default)) fail(`${tweak}: choice "${row.key}" default must be one of its options`);
    }
  }
}

const source = readJSON(path.join(root, "source", "source.json"));
if (typeof source.name !== "string" || !source.name) fail('source/source.json needs "name"');

const tweaksDir = path.join(root, "source", "tweaks");
const entries = fs.existsSync(tweaksDir) ? fs.readdirSync(tweaksDir).sort() : [];
const packages = [];

for (const entry of entries) {
  const dir = path.join(tweaksDir, entry);
  const packageFile = path.join(dir, "package.json");
  if (!fs.statSync(dir).isDirectory() || !fs.existsSync(packageFile)) continue;
  const pkg = readJSON(packageFile);
  for (const field of ["id", "name", "version"]) {
    if (typeof pkg[field] !== "string" || !pkg[field]) fail(`${entry}/package.json needs "${field}" (text)`);
  }
  if (!ID_RE.test(pkg.id)) fail(`${entry}: "id" may hold letters, digits, ".", "-", "_"`);
  if (packages.some((p) => p.id === pkg.id)) fail(`${entry}: the id ${pkg.id} is used twice`);
  if (pkg.only !== undefined && !["duo", "bar"].includes(pkg.only)) fail(`${entry}: "only" is "duo" or "bar"`);
  if (pkg.app !== undefined && !BUNDLE_RE.test(pkg.app)) fail(`${entry}: "app" must be a bundle identifier`);
  const scriptFile = path.join(dir, "tweak.js");
  if (!fs.existsSync(scriptFile)) fail(`${entry}: no tweak.js`);
  const script = fs.readFileSync(scriptFile, "utf8");
  if (!script.trim()) fail(`${entry}: tweak.js is empty`);
  validatePrefs(entry, pkg.prefs ?? []);
  const iconFile = path.join(dir, "icon.png");
  packages.push({ pkg, script, iconFile: fs.existsSync(iconFile) ? iconFile : null });
}

if (!packages.length) fail(`no tweak found in ${path.relative(root, tweaksDir)}`);

fs.mkdirSync(path.join(outDir, "packages"), { recursive: true });
fs.mkdirSync(path.join(outDir, "icons"), { recursive: true });
for (const generated of ["packages", "icons"]) {
  const dir = path.join(outDir, generated);
  for (const name of fs.readdirSync(dir)) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
}

const repo = { name: source.name, description: source.description ?? "", packages: [] };
const sourceIcon = path.join(root, "source", source.icon ?? "icon.png");
if (fs.existsSync(sourceIcon)) {
  fs.copyFileSync(sourceIcon, path.join(outDir, "icon.png"));
  repo.icon = "icon.png";
}

for (const { pkg, script, iconFile } of packages) {
  const body = {};
  for (const key of INDEX) if (pkg[key] !== undefined) body[key] = pkg[key];
  body.prefs = pkg.prefs ?? [];
  body.script = script;
  const data = Buffer.from(JSON.stringify(body, null, 1), "utf8");
  const rel = `packages/${pkg.id}-${pkg.version}.json`;
  fs.writeFileSync(path.join(outDir, rel), data);
  const item = {};
  for (const key of INDEX) if (pkg[key] !== undefined) item[key] = pkg[key];
  item.file = rel;
  item.sha256 = sha256(data);
  if (iconFile) {
    fs.copyFileSync(iconFile, path.join(outDir, "icons", `${pkg.id}.png`));
    item.icon = `icons/${pkg.id}.png`;
  }
  repo.packages.push(item);
}

const repoData = JSON.stringify(repo, null, 1);
fs.writeFileSync(path.join(outDir, "repo.json"), repoData);

if (check) {
  const drift = [];
  for (const rel of ["repo.json", "icon.png", ...repo.packages.flatMap((p) => [p.file, p.icon].filter(Boolean))]) {
    const built = path.join(outDir, rel);
    const shipped = path.join(root, "docs", rel);
    if (!fs.existsSync(built) || !fs.existsSync(shipped) || !fs.readFileSync(built).equals(fs.readFileSync(shipped))) drift.push(rel);
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  if (drift.length) {
    console.error(`build: docs/ is out of date (${drift.join(", ")}). Run: node tools/build.mjs`);
    process.exit(1);
  }
  console.log(`build: docs/ is up to date (${packages.length} tweak${packages.length === 1 ? "" : "s"})`);
} else {
  console.log(`build: ${path.relative(root, outDir) || "."}/repo.json — ${packages.length} tweak${packages.length === 1 ? "" : "s"} (${packages.map((p) => p.pkg.name).join(", ")})`);
}
