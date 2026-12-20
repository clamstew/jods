#!/usr/bin/env node
/**
 * Verify published integration entry points have matching declaration files
 * referenced by package.json `exports` / `typesVersions`.
 *
 * ESM `import` resolves `.d.ts`; CJS `require` resolves `.d.cts` so node16 /
 * nodenext consumers do not load ESM declarations from this `"type": "module"`
 * package.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

const failures = [];

function conditionTypes(condition) {
  if (!condition) return undefined;
  if (typeof condition === "string") return undefined;
  if (typeof condition.types === "string") return condition.types;
  return undefined;
}

for (const [subpath, conditions] of Object.entries(pkg.exports ?? {})) {
  if (!conditions || typeof conditions !== "object") continue;

  const importTypes =
    conditionTypes(conditions.import) ??
    (typeof conditions.types === "string" ? conditions.types : undefined);
  const requireTypes = conditionTypes(conditions.require);

  if (!importTypes) {
    failures.push(`${subpath}: missing exports import types`);
  } else if (!existsSync(resolve(root, importTypes))) {
    failures.push(`${subpath}: import types file missing at ${importTypes}`);
  }

  if (!requireTypes) {
    failures.push(`${subpath}: missing exports require types`);
  } else if (!requireTypes.endsWith(".d.cts")) {
    failures.push(`${subpath}: require types should end with .d.cts`);
  } else if (!existsSync(resolve(root, requireTypes))) {
    failures.push(`${subpath}: require types file missing at ${requireTypes}`);
  }

  // typesVersions mirror for non-root subpaths (classic resolution)
  if (subpath !== ".") {
    const key = subpath.replace(/^\.\//, "");
    const tv = pkg.typesVersions?.["*"]?.[key];
    if (!tv || !tv.length) {
      failures.push(`${subpath}: missing typesVersions["*"]["${key}"]`);
    } else if (importTypes && tv[0] !== importTypes) {
      failures.push(
        `${subpath}: typesVersions ${tv[0]} !== exports import types ${importTypes}`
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
