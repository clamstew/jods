import { createRequire } from "module"; import { build } from "./build.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [from = 1, n = 1000, steps = 8, only = "", lib] = process.argv.slice(2);
const b = await chromium.launch(), p = await b.newPage(); p.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 300))); p.on("console", (m) => console.log("console", m.text().slice(0, 300)));
await p.setContent("<!doctype html><body>"); await p.addScriptTag({ content: await build("fuzz3.js", lib || undefined) });
if (process.env.NOMOVE) await p.evaluate(() => { window.NOMOVE = 1; for (const c of [Element, Document, DocumentFragment]) delete c.prototype.moveBefore; });
if (process.env.TRACE) { console.log(await p.evaluate((s) => { window.TRACE = 1; return run3(s, 8); }, +from)); process.exit(); }
const q = await p.evaluate(([f, n, s, o]) => many3(f, n, s, o), [+from, +n, +steps, only]); console.log(q.programs, "programs"); for (const x of q.bad) console.log(JSON.stringify(x));
await b.close();
