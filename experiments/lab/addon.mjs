// node addon.mjs <src folder>: gzip that each optional part adds to an app with store, jods/element and jods/html
import { gzipSync } from "node:zlib"; import { createRequire } from "node:module"; import { join } from "node:path";
const { build } = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json"))("esbuild");
const base = `import { store } from "./index.ts"; import { JodsElement, define } from "./element/index.ts"; import { html } from "./html/index.ts"; window.a = [store, JodsElement, define, html];`;
const size = async (code, src) => gzipSync((await build({ stdin: { contents: code, resolveDir: src }, bundle: true, minify: true, format: "esm", target: "es2022", write: false, logLevel: "error", define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" } })).outputFiles[0].contents, { level: 9 }).length;
for (const src of process.argv[2].split(",")) { const from = await size(base, src), out = ["base " + from];
  const parts = { computed: `import { computed as x } from "./computed/index.ts"`, batch: `import { batch as x } from "./batch/index.ts"`, json: `import { json as x } from "./json/index.ts"`, history: `import { history as x } from "./history/index.ts"`, "persist/local": `import * as x from "./persist/local.ts"`, persist: `import { persist as x } from "./persist/index.ts"`, sync: `import { sync as x } from "./sync/index.ts"` };
  for (const k in parts) try { out.push(k + " +" + ((await size(base + parts[k] + "; window.b = x;", src)) - from)); } catch (e) { out.push(k + " fails: " + e.message.split("\n")[1]?.slice(0, 120)); }
  try { out.push("all +" + ((await size(base + Object.values(parts).map((p, i) => p.replace(/ x /, ` x${i} `) + `; window.b${i} = x${i};`).join("\n"), src)) - from)); } catch {}
  console.log(src, out.join(", ")); }
