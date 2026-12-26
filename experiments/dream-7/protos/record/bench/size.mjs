// What each part costs, minified and gzipped, next to jods 5.0.5
import { gzipSync } from "node:zlib"; import { bundle } from "../test/build.mjs"; import { createRequire } from "node:module"; import { join } from "node:path";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild"); const dist = join(import.meta.dirname, "../../../main/dist");
const gz = (t) => gzipSync(t, { level: 9 }).length;
const mine = async (names) => gz(await bundle(`import { ${names} } from "./index"; console.log(${names});`, "production", true));
const jods = async (parts) => gz((await build({ stdin: { contents: Object.entries(parts).map(([f, n]) => `import { ${n} } from "./${f}";`).join("") + `console.log(${Object.values(parts).join()});`, resolveDir: dist }, bundle: true, format: "esm", target: "es2022", write: false, minify: true, logLevel: "error", define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"] })).outputFiles[0].text);
const st = { "index.js": "store" }, h = { "history.js": "history" }, p = { "persist-local.js": "persist" }, s = { "sync.js": "sync" }, b = { "batch.js": "batch" }, page = { "element.js": "JodsElement", "html.js": "html" };
const rows = [
  ["state", "state", st], ["state + page", "state,draw,html", { ...st, ...page }], ["state + undo", "state,history", { ...st, ...h }], ["state + saving, tabs", "state,save", { ...st, ...p }], ["state + sync", "state,sync", { ...st, ...s }],
  ["state + undo, saving, tabs", "state,history,save", { ...st, ...h, ...p }], ["state + all four", "state,history,save,sync", { ...st, ...h, ...p, ...s }], ["everything with the page", "state,draw,html,history,save,sync", { ...st, ...page, ...h, ...p, ...s }],
];
const table = []; let base;
for (const [name, a, c] of rows) { const x = await mine(a), y = await jods(c); base ??= [x, y]; table.push([name, x, y, x - base[0], y - base[1]]); }
console.log("bytes, gzip".padEnd(30), "record", "jods 5", " on top of the state:");
for (const [n, x, y, dx, dy] of table) console.log(n.padEnd(30), String(x).padStart(6), String(y).padStart(6), String(dx).padStart(8), String(dy).padStart(6));

// The same, if a build also shortens the names that only the library itself uses:
const own = /^(goneTime|onlyTime|nodes|uses|lists|only|times|order|dirty|readers|news|names|made|changes|added|todo|clock|home|proxy|root|gone|place|entry|field|swap|copied|known|blank|foreign|revert|merge|receive|since|flush|compare|sort_|tell)$/;
const short = async (names) => gz((await build({ stdin: { contents: await bundle(`import { ${names} } from "./index"; console.log(${names});`, "production", false) }, format: "esm", target: "es2022", write: false, minify: true, bundle: true, mangleProps: own })).outputFiles[0].text);
console.log("with short private names: state", await short("state"), "| all four", await short("state,history,save,sync"), "| everything", await short("state,draw,html,history,save,sync"));
