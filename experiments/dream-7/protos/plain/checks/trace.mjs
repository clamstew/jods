import { resolve } from "node:path"; import { start, bundle, root } from "./lab.mjs"; import { readFileSync } from "node:fs";
const who = process.argv[2] ?? "plain", lab = await start(), page = await lab.browser.newPage(); await page.goto(lab.url);
await page.evaluate((lit) => { localStorage["packing-list"] = JSON.stringify(lit ? Array.from({ length: 1000 }, (_, i) => ({ id: "i" + i, name: "Thing " + i, packed: false })) : { items: Array.from({ length: 1000 }, (_, i) => ({ id: "i" + i, name: "Thing " + i, packed: false })) }); }, who === "base-lit-html");
await page.addScriptTag({ type: "module", content: await bundle(readFileSync(resolve(root, "..", who, "apps/packing/main.ts"), "utf8")) }); await page.waitForTimeout(1500);
await page.getByTestId("name").nth(500).focus(); await page.waitForTimeout(500);
await lab.browser.startTracing(page, { categories: ["devtools.timeline", "blink", "toplevel", "disabled-by-default-devtools.timeline"] });
await page.evaluate(async () => { const el = document.activeElement; for (let i = 0; i < 20; i++) { await new Promise((d) => setTimeout(d, 20)); el.setRangeText("x", 3, 3, "end"); el.dispatchEvent(new InputEvent("input", { bubbles: true })); void document.body.offsetHeight; } });
const { traceEvents } = JSON.parse((await lab.browser.stopTracing()).toString()); const by = {};
for (const e of traceEvents) if (e.ph === "X" && e.dur) { const k = e.name + (e.args?.data?.functionName ? " " + e.args.data.functionName : ""); by[k] ??= [0, 0]; by[k][0] += e.dur / 1000; by[k][1]++; }
console.log(Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).slice(0, +process.argv[3] || 25).map(([k, [ms, n]]) => `${ms.toFixed(1).padStart(8)} ms ${String(n).padStart(5)} × ${k}`).join("\n")); await lab.close();
