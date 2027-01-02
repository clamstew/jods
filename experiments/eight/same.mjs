// Control: each app against itself. Every difference here is a mistake of the player.
import { createRequire } from "node:module"; import { readFileSync, readdirSync } from "node:fs"; import { join } from "node:path"; import { serve, words } from "./play/serve.mjs";
import { work } from "./mutants.mjs";
const { chromium } = createRequire("/")("playwright"), E = work, time = +process.argv[2] || 5000, only = process.argv[3];
const s = await serve(join(E, process.env.APPS ?? "apps"), join(import.meta.dirname, "play")), b = await chromium.launch(); const p = await b.newPage(); p.on("console", (m) => m.text().includes("willRead") || console.log("  page:", m.text().slice(0, 300))); p.on("pageerror", (e) => console.log("  page error:", e.message.slice(0, 300)));
for (const app of readdirSync(join(E, process.env.APPS ?? "apps")).filter((a) => !a.includes(".") && (!only || only.split(",").includes(a)))) {
  await p.goto(s.url + "/play/index.html"); await p.waitForFunction(() => window.ready && window.apis);
  const src = join(E, process.env.APPS ?? "apps", app, "src"), w = words(readdirSync(src).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(join(src, f), "utf8")));
  const r = await p.evaluate(async ({ app, w, time, seed, other }) => { const r = await differences({ branches: [], most: 30, pages: [`/${app}/0/`, `/${app}/${other}/`], api: apis[app], words: w, time, seed }); ; return r; }, { app, w, time, seed: +(process.env.SEED ?? 3), other: process.env.OTHER ?? 0 });
  console.log(app.padEnd(18), r.sessions, "sessions", r.steps, "steps", r.found.length || "no", "differences", r.found.map((f) => `[${f.steps.length}] ${(f.what ?? JSON.stringify(f.looks ?? (f.order ? "order" : [f.before, f.now]))).slice(0, 300)}`).join("\n     "));
}
await b.close(); s.close();
