#!/usr/bin/env node
/**
 * Fails when tracked text still has an em dash, an en dash, or a GitHub
 * reference to another clamstew repository besides clamstew/jods.
 *
 * CHANGELOG.md keeps historical dashes. Lockfiles and binary files are skipped.
 *
 * Usage:
 *   node scripts/check-copy-hygiene.mjs
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname } from "node:path";

const EM_DASH = /\u2014/;
const EN_DASH = /\u2013/;
const OTHER_REPO = /clamstew\/(?!jods\b)[a-z0-9._-]+/i;

const SKIP_NAMES = new Set([
  "CHANGELOG.md",
  "pnpm-lock.yaml",
  "package-lock.json",
  "yarn.lock",
]);

const BINARY_EXT = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".jar",
  ".wasm",
  ".gz",
  ".zip",
  ".pdf",
  ".mp4",
  ".webm",
  ".bin",
]);

function trackedFiles() {
  return execSync("git ls-files -z", { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

function isBinary(path, buf) {
  if (BINARY_EXT.has(extname(path).toLowerCase())) return true;
  return buf.includes(0);
}

const failures = [];

for (const file of trackedFiles()) {
  const base = file.split("/").pop();
  if (SKIP_NAMES.has(base) || file.endsWith("/pnpm-lock.yaml")) continue;

  let buf;
  try {
    buf = readFileSync(file);
  } catch {
    continue;
  }
  if (isBinary(file, buf)) continue;

  const text = buf.toString("utf8");
  const lines = text.split(/\n/);
  lines.forEach((line, i) => {
    if (EM_DASH.test(line) || EN_DASH.test(line)) {
      failures.push(`${file}:${i + 1}: em dash or en dash`);
    }
    const other = line.match(OTHER_REPO);
    if (other) {
      failures.push(`${file}:${i + 1}: unexpected repository reference`);
    }
  });
}

if (failures.length) {
  console.error("check-copy-hygiene failed:\n" + failures.join("\n"));
  process.exit(1);
}

console.log("check-copy-hygiene: ok");
