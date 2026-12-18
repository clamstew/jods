#!/usr/bin/env node
/**
 * Verify published integration entry points have matching .d.ts files
 * referenced by package.json `exports` / `typesVersions`.
 *
 * Does not fix moduleResolution node16/nodenext extensionless relative
 * imports inside those .d.ts files (tracked separately as #118).
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

const failures = [];

for (const [subpath, conditions] of Object.entries(pkg.exports ?? {})) {
  if (!conditions || typeof conditions !== "object") continue;
  const typesPath = conditions.types;
  if (!typesPath) {
    failures.push(`${subpath}: missing exports.types`);
    continue;
  }
  const abs = resolve(root, typesPath);
  if (!existsSync(abs)) {
    failures.push(`${subpath}: types file missing at ${typesPath}`);
  }

  // typesVersions mirror for non-root subpaths
  if (subpath !== ".") {
    const key = subpath.replace(/^\.\//, "");
    const tv = pkg.typesVersions?.["*"]?.[key];
    if (!tv || !tv.length) {
      failures.push(`${subpath}: missing typesVersions["*"]["${key}"]`);
    } else if (tv[0] !== typesPath) {
      failures.push(
        `${subpath}: typesVersions ${tv[0]} !== exports.types ${typesPath}`
      );
    }
  }
}

if (failures.length) {
  console.error("Integration .d.ts check failed:\n" + failures.join("\n"));
  process.exit(1);
}

console.log(
  `OK: ${Object.keys(pkg.exports).length} export entries have resolvable types paths.`
);
