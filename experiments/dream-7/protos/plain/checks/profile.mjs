// Where the time of one letter goes, in the packing list with 1,000 things: node checks/profile.mjs [app source or "rows"]
import { start, bundle, root } from "./lab.mjs"; import { readFileSync } from "node:fs";
const lab = await start(), what = process.argv[2] ?? "typing", page = await lab.browser.newPage(); await page.goto(lab.url);
await page.evaluate(() => { localStorage["packing-list"] = JSON.stringify({ items: Array.from({ length: 1000 }, (_, i) => ({ id: "i" + i, name: "Thing " + i, packed: false })) }); });
await page.addScriptTag({ type: "module", content: await bundle(readFileSync(`${root}/apps/${what === "typing" ? "packing/main.ts" : "rows/main.js"}`, "utf8"), "production-readable") }); await page.waitForTimeout(500);
const c = await page.context().newCDPSession(page); await c.send("Profiler.enable"); await c.send("Profiler.setSamplingInterval", { interval: 100 });
if (what === "typing") await page.getByTestId("name").nth(500).focus(); else await page.evaluate(() => app.set(Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, label: "acorn " + i }))));
await c.send("Profiler.start");
const ms = await page.evaluate(async (what) => { const el = document.activeElement, all = []; for (let i = 0; i < 20; i++) { await new Promise((d) => setTimeout(d, 20)); const t = performance.now(); if (what === "typing") { el.setRangeText("x", 3, 3, "end"); el.dispatchEvent(new InputEvent("input", { bubbles: true })); } else app[what](); const s = performance.now(); void document.body.offsetHeight; all.push([+(s - t).toFixed(1), +(performance.now() - s).toFixed(1)]); } return all; }, what);
const { profile } = await c.send("Profiler.stop"); const self = {}, n = Object.fromEntries(profile.nodes.map((x) => [x.id, x])); profile.samples.forEach((id, i) => { const k = n[id].callFrame.functionName + ":" + n[id].callFrame.lineNumber; self[k] = (self[k] ?? 0) + profile.timeDeltas[i] / 1000; });
console.log("script, layout ms:", JSON.stringify(ms)); console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => v.toFixed(1).padStart(8) + " ms " + k).join("\n")); await lab.close();
