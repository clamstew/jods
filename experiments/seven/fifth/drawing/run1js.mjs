import { createRequire } from "module"; import { build } from "./build.mjs"; import { fileURLToPath } from "url";
const { JSDOM } = createRequire(new URL("../u2/package.json", import.meta.url))("jsdom");
const [entry = "fuzz1.js", call = "many(1,300,5)"] = process.argv.slice(2);
const d = new JSDOM("<!doctype html><body>", { runScripts: "outside-only", pretendToBeVisual: true }); d.window.eval(await build(entry)); const q = await d.window.eval(call); const { bad, ...rest } = q; console.log(JSON.stringify(rest)); for (const x of bad || []) { console.log("----", x.seed, x.step, x.kind, x.c || "", x.err || x.why || ""); if (x.diff) console.log("JODS :", x.diff.jods, "\nOTHER:", x.diff.other, "\nNOW :", x.x); } process.exit();
