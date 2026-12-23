// Bundles each benchmark app into one file and prints gzipped sizes.
// Usage: node bench/build.mjs <out dir> <jods 3.4 dist dir> <dir with preact in node_modules>
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import { readFileSync, mkdirSync, writeFileSync, realpathSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [out, jods34, scratch] = process.argv.slice(2).map((p) => resolve(p));
const require = createRequire(realpathSync(resolve(here, "../../../node_modules/vite/package.json")));
const esbuild = require("esbuild");
mkdirSync(out, { recursive: true });

const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length;
// For one extra line in the table: the same code with every error message
// emptied, to show how many bytes the messages are.
const noText = {
  name: "no-error-text",
  setup(build) {
    build.onLoad({ filter: /moonshot[\\/]src[\\/].*\.ts$/ }, (args) => ({
      loader: "ts",
      contents: readFileSync(args.path, "utf8")
        .replace(/fail\(\s*(`[^`]*`|"[^"]*")\s*\)/g, 'fail("")')
        .replace(/new Error\(\s*(`[^`]*`|"[^"]*")\s*\)/g, 'new Error("")'),
    }));
  },
};
async function bundle(entry, name, format = "iife", plugins = []) {
  const outfile = resolve(out, name + ".js");
  await esbuild.build({
    plugins,
    entryPoints: [entry], outfile, bundle: true, minify: true, format, target: "es2022",
    // The repo has its own preact; make every import use the one copy next to @preact/signals.
    alias: { JODS34: jods34, preact: resolve(scratch, "node_modules/preact"), "@preact/signals": resolve(scratch, "node_modules/@preact/signals") }, logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  return gz(outfile);
}

const sizes = {};
for (const impl of ["moonshot", "plain", "jods34", "preact"])
  sizes["app: " + impl] = await bundle(resolve(here, "impl", impl + ".js"), impl);

// Library sizes on their own: what an app pays before it writes a line.
const lib = async (label, code, plugins) => {
  const entry = resolve(out, "_entry.js");
  writeFileSync(entry, code);
  sizes[label] = await bundle(entry, "_lib", "esm", plugins);
};
const src = resolve(here, "../src");
await lib("moonshot: store", `export { store, computed, json, batch, effect, onUpdate } from "${src}/core.ts"`);
await lib("moonshot: store + html + each + JodsElement", `export { store, computed, json, batch, effect, onUpdate } from "${src}/core.ts"; export { html, each, mount, JodsElement } from "${src}/html.ts"`);
await lib("moonshot: the same, error messages emptied", `export { store, computed, json, batch, effect, onUpdate } from "${src}/core.ts"; export { html, each, mount, JodsElement } from "${src}/html.ts"`, [noText]);
const base = `export { store, computed, json, batch, effect, onUpdate } from "${src}/core.ts"; export { html, each, mount, JodsElement } from "${src}/html.ts";`;
await lib("moonshot: + undo", `${base} export { undo } from "${src}/undo.ts"`);
await lib("moonshot: + undo + persist", `${base} export { undo } from "${src}/undo.ts"; export { persist } from "${src}/persist.ts"`);
await lib("moonshot: + undo + persist + sync (everything)", `${base} export { undo } from "${src}/undo.ts"; export { persist } from "${src}/persist.ts"; export { sync } from "${src}/sync.ts"`);
await lib("jods 3.4: store", `export { store, computed, json, onUpdate } from "${jods34}/index.js"; export { batch } from "${jods34}/batch.js"`);
await lib("jods 3.4: store + batch + html + element", `export { store, computed, json, onUpdate } from "${jods34}/index.js"; export { batch } from "${jods34}/batch.js"; export { html, render } from "${jods34}/html.js"; export { JodsElement } from "${jods34}/element.js"`);
await lib("jods 3.4: + history + persist + sync", `export * from "${jods34}/index.js"; export { batch } from "${jods34}/batch.js"; export { html, render } from "${jods34}/html.js"; export { JodsElement } from "${jods34}/element.js"; export { history } from "${jods34}/history.js"; export { persist } from "${jods34}/persist.js"; export { sync } from "${jods34}/sync.js"`);
await lib("preact", `export { h, render, Component } from "preact"`);
await lib("preact + @preact/signals", `export { h, render, Component } from "preact"; export { signal, computed, effect, batch } from "@preact/signals"`);
for (const [k, v] of Object.entries(sizes)) console.log(String(v).padStart(7), "B gzip  ", k);
writeFileSync(resolve(out, "sizes.json"), JSON.stringify(sizes, null, 2));
