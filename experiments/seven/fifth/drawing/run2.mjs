import { createRequire } from "module"; import { build } from "./build.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [what = "matrix", from = 1, n = 1000, lib] = process.argv.slice(2);
const b = await chromium.launch(), p = await b.newPage(); p.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 300)));
await p.setContent("<!doctype html><body>"); await p.addScriptTag({ content: await build("fuzz2.js", lib) });
if (what === "matrix") { const { n, out } = await p.evaluate(() => matrix()); console.log("renders", n); for (const k in out) { console.log("##", k, out[k].length); console.log(out[k].slice(0, 400).join("\n")); } }
else { const q = await p.evaluate(([f, n]) => errors(f, n), [+from, +n]); console.log(q.n, "renders,", q.threw, "threw"); for (const x of q.bad) console.log(x); }
await b.close();
