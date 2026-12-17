#!/usr/bin/env node
/**
 * Measure gzipped size of a minimal store-equivalent import for each library.
 *
 * Method (same for every library):
 * 1. Write a tiny ESM entry that imports only the store/create API.
 * 2. Bundle with esbuild (bundle: true, format: esm, minify: true, platform: browser,
 *    tree-shaking on). Externalize nothing for the state libs themselves.
 * 3. gzip the output with zlib level 9 and report byte length.
 *
 * jods is measured from the built `dist/index.js` (published artifact).
 * Competitors are measured from their installed package entry points.
 *
 * Prints a Markdown table to stdout. Pass --json for machine-readable output.
 */

import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const require = createRequire(import.meta.url);

function resolveEsbuildBin() {
  try {
    return require.resolve("esbuild/bin/esbuild");
  } catch {
    // pnpm may nest esbuild under vite / size-limit
    const candidates = [
      join(root, "node_modules/.pnpm/node_modules/.bin/esbuild"),
      join(root, "node_modules/vite/node_modules/.bin/esbuild"),
    ];
    for (const c of candidates) {
      try {
        readFileSync(c);
        return c;
      } catch {
        /* try next */
      }
    }
    throw new Error("esbuild binary not found; run pnpm install");
  }
}

const ESBUILD = resolveEsbuildBin();

try {
  readFileSync(join(root, "dist/index.js"));
} catch {
  console.error(
    "Missing dist/index.js — run `pnpm build` before `pnpm bench:size`."
  );
  process.exit(1);
}

const LIBRARIES = [
  {
    name: "jods",
    import: '{ store }',
    // Prefer published build output so size matches what consumers get.
    code: `import { store } from ${JSON.stringify(join(root, "dist/index.js"))};\nexport { store };\n`,
  },
  {
    name: "valtio",
    import: "{ proxy }",
    code: `import { proxy } from "valtio/vanilla";\nexport { proxy };\n`,
  },
  {
    name: "zustand",
    import: "{ createStore }",
    code: `import { createStore } from "zustand/vanilla";\nexport { createStore };\n`,
  },
  {
    name: "@preact/signals-core",
    import: "{ signal }",
    code: `import { signal } from "@preact/signals-core";\nexport { signal };\n`,
  },
];

function measure(lib) {
  // Keep the temp entry under the repo so esbuild resolves node_modules.
  const safeName = lib.name.replace(/[^a-z0-9_-]+/gi, "-");
  const dir = mkdtempSync(join(root, "bench", `.size-${safeName}-`));
  const entry = join(dir, "entry.js");
  const outfile = join(dir, "out.js");
  writeFileSync(entry, lib.code);

  const result = spawnSync(
    ESBUILD,
    [
      entry,
      "--bundle",
      "--format=esm",
      "--minify",
      "--platform=browser",
      `--outfile=${outfile}`,
    ],
    {
      encoding: "utf8",
      cwd: root,
      env: process.env,
    }
  );

  if (result.status !== 0) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error(
      `esbuild failed for ${lib.name}:\n${result.stderr || result.stdout}`
    );
  }

  const raw = readFileSync(outfile);
  const gzipped = gzipSync(raw, { level: 9 });
  rmSync(dir, { recursive: true, force: true });

  return {
    name: lib.name,
    import: lib.import,
    minifiedBytes: raw.length,
    gzipBytes: gzipped.length,
  };
}

const results = LIBRARIES.map(measure);

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log("## Bundle size (esbuild minify + gzip level 9)\n");
  console.log("| Library | Import | Minified | Gzipped |");
  console.log("| --- | --- | ---: | ---: |");
  for (const r of results) {
    console.log(
      `| ${r.name} | \`${r.import}\` | ${(r.minifiedBytes / 1000).toFixed(2)} kB | ${(r.gzipBytes / 1000).toFixed(2)} kB |`
    );
  }
  console.log(
    "\n_Method: esbuild `--bundle --minify --format=esm --platform=browser`, then `zlib.gzipSync(..., { level: 9 })`. jods uses `dist/index.js`; others use their package entries._\n"
  );
}
