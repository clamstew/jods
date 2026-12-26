// bytes.mjs <variant>...: gzip of each app, without the tests
import { createRequire } from "node:module"; import { gzipSync } from "node:zlib"; import { existsSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
for (const v of process.argv.slice(2)) {
  const d = join(import.meta.dirname, "variants", v), row = [];
  for (const app of ["counter", "packing", "orders", "timers", "rows"]) {
    const plugin = (await import(pathToFileURL(join(d, "plugin.mjs")))).default();
    const entry = ["main.ts", "main.js"].map((f) => join(d, "../../apps", app, f)).find(existsSync);
    const js = (await build({ entryPoints: [entry], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], plugins: [plugin], legalComments: "none" })).outputFiles[0].text;
    if (process.env.OUT) writeFileSync(join(process.env.OUT, `${v}-${app}.js`), js);
    row.push([app, gzipSync(js, { level: 9 }).length]);
  }
  console.log(v.padEnd(18), row.map(([a, n]) => `${a} ${n}`).join("  "), " three apps", row.slice(1, 4).reduce((a, [, n]) => a + n, 0));
}
