// Control: each app against itself. Every difference here is a mistake of the player.
import { createRequire } from "node:module"; import { readFileSync, readdirSync } from "node:fs"; import { join } from "node:path"; import { serve, words } from "./play/serve.mjs";
import { work } from "./mutants.mjs";
const { chromium } = createRequire("/")("playwright"), E = work, time = +process.argv[2] || 5000, only = process.argv[3];
const s = await serve(join(E, process.env.APPS ?? "apps"), join(import.meta.dirname, "play")), b = await chromium.launch(); const p = await b.newPage(); p.on("console", (m) => m.text().includes("willRead") || console.log("  page:", m.text().slice(0, 300))); p.on("pageerror", (e) => console.log("  page error:", e.message.slice(0, 300)));
for (const app of readdirSync(join(E, process.env.APPS ?? "apps")).filter((a) => !a.includes(".") && (!only || only.split(",").includes(a)))) {
  await p.goto(s.url + "/play/index.html"); await p.waitForFunction(() => window.ready && window.apis);
  const src = join(E, process.env.APPS ?? "apps", app, "src"), w = words(readdirSync(src).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(join(src, f), "utf8")));
  const r = await p.evaluate(async ({ app, w, time }) => { const r = await compare({ pages: [`/${app}/0/`, `/${app}/0/`], api: apis[app], words: w, time, seed: 3 }); return r; }, { app, w, time });
  console.log(app.padEnd(18), r.sessions, "sessions", r.steps, "steps", r.took, "ms", r.found.length ? "DIFFERENT " + JSON.stringify(r.found[0]).slice(0, 700) : "same", "|", r.starts, "starts"); if (process.argv[4]) console.log(r.used.map(([k, n]) => `${k}:${n}`).join("  "));
}
await b.close(); s.close();
