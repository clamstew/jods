import { createRequire } from "module"; import { build } from "./build.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [from = 1, n = 1000, steps = 6, opt = "{}", lib] = process.argv.slice(2);
const b = await chromium.launch(), p = await b.newPage(); p.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 300)));
await p.setContent("<!doctype html><body>"); await p.addScriptTag({ content: await build("fuzz1.js", lib) });
const r = await p.evaluate(([f, n, s, o]) => many(f, n, s, o), [+from, +n, +steps, JSON.parse(opt)]);
const { bad, ...rest } = r; console.log(JSON.stringify(rest)); for (const x of bad) { console.log("----", x.seed, x.step, x.kind, x.c || "", x.err || ""); if (x.diff) console.log("JODS :", x.diff.jods, "\nOTHER:", x.diff.other); console.log("NOW :", x.x); }
await b.close();
