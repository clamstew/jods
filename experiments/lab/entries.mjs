// node entries.mjs <src folder,...>: gzip of { store }, jods/element and jods/html, each bundled alone
import { gzipSync } from "node:zlib"; import { createRequire } from "node:module"; import { join } from "node:path";
const { build } = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json"))("esbuild");
for (const src of process.argv[2].split(",")) { const out = [];
  for (const [name, code] of [["store", `export { store } from "./index.ts"`], ["element", `export * from "./element/index.ts"`], ["html", `export * from "./html/index.ts"`], ["history", `export * from "./history/index.ts"`]]) {
    const o = await build({ stdin: { contents: code, resolveDir: src }, bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" } });
    out.push(name + " " + gzipSync(o.outputFiles[0].contents, { level: 9 }).length); }
  console.log(src, out.join(", ")); }
