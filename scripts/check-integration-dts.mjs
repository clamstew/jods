#!/usr/bin/env node
/**
 * Asks TypeScript which declaration file it finds for each public entry, in each
 * way it can look: node16 `import` and `require`, bundler, and node10, which reads
 * `typesVersions`. `require` must get a `.d.cts`: this package is `"type": "module"`.
 *
 * Also checks that dist/ has no other declaration files. One file for each entry is
 * all that people and coding agents have to read.
 */
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), ".."));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const { ModuleKind: M, ModuleResolutionKind: R } = ts;

const ways = [
  ["node16 import", { module: M.Node16, moduleResolution: R.Node16 }, M.ESNext, ".d.ts"],
  ["node16 require", { module: M.Node16, moduleResolution: R.Node16 }, M.CommonJS, ".d.cts"],
  ["bundler", { module: M.ESNext, moduleResolution: R.Bundler }, undefined, ".d.ts"],
  ["development", { module: M.ESNext, moduleResolution: R.Bundler, customConditions: ["development"] }, undefined, ".d.ts"],
  ["node10", { module: M.CommonJS, moduleResolution: R.Node10 }, undefined, ".d.ts"],
];

const failures = [];
const wanted = new Set();
const app = mkdtempSync(join(tmpdir(), "jods-resolve-"));
try {
  mkdirSync(join(app, "node_modules"));
  symlinkSync(root, join(app, "node_modules/jods"), "dir");
  for (const [way, options, mode] of ways) {
    // An editor would offer it as an import, and no runtime finds it.
    if (ts.resolveModuleName("jods/index", join(app, "app.ts"), options, ts.sys, undefined, undefined, mode).resolvedModule) {
      failures.push(`jods/index (${way}): must not be found`);
    }
  }
  for (const subpath of Object.keys(pkg.exports)) {
    const name = subpath === "." ? "index" : subpath.slice(2).replaceAll("/", "-");
    for (const [way, options, mode, extension] of ways) {
      const want = `dist/${name}${extension}`;
      wanted.add(want);
      const found = ts.resolveModuleName(
        join("jods", subpath), join(app, "app.ts"), options, ts.sys, undefined, undefined, mode
      ).resolvedModule?.resolvedFileName;
      const got = found && relative(root, realpathSync(found));
      if (got !== want) failures.push(`${subpath} (${way}): expected ${want}, got ${got}`);
    }
  }
} finally {
  rmSync(app, { recursive: true, force: true });
}

for (const file of readdirSync(join(root, "dist"), { recursive: true })) {
  if (/\.d\.c?ts$/.test(file) && !wanted.has(`dist/${file}`)) {
    failures.push(`dist/${file}: nobody can import this`);
  }
}

if (failures.length) {
  console.error("Integration .d.ts check failed:\n" + failures.join("\n"));
  process.exit(1);
}

console.log(`OK: ${Object.keys(pkg.exports).length} export entries have resolvable types paths.`);
