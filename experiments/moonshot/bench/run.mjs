// Runs each bundled app in Chromium and prints median script times.
// Usage: node bench/run.mjs <out dir> [rows=1000] [reps=15] [impls=moonshot,plain,jods34,preact]
import { createRequire } from "node:module";
import { realpathSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(realpathSync(resolve(here, "../../../node_modules/vite/package.json")));
const { chromium } = require("playwright");
const out = resolve(process.argv[2]);
const n = +(process.argv[3] || 1000);
const reps = +(process.argv[4] || 15);
const impls = (process.argv[5] || "moonshot,plain,jods34,preact").split(",");

const scenario = async ({ n, reps }) => {
  const impl = window.impl;
  const app = document.getElementById("app");
  impl.mount(app);
  await impl.flush();
  const rows = () => app.querySelectorAll("tr");
  const check = (cond, what) => { if (!cond) throw new Error(impl.name + ": " + what); };
  const times = { create: [], edit: [], swap: [], remove: [], clear: [] };
  // performance.now() is coarse in a page (0.1 ms), so small steps are
  // repeated K times, each followed by its own flush, and averaged.
  const K = 20;
  const time = async (key, k, fn, verify) => {
    const t0 = performance.now();
    for (let i = 0; i < k; i++) { fn(i); await impl.flush(); }
    const t1 = performance.now();
    verify();
    document.body.offsetHeight; // layout, not counted
    times[key].push((t1 - t0) / k);
  };
  for (let r = 0; r < reps + 3; r++) {
    await time("create", 1, () => impl.create(n), () => check(rows().length === n, "create"));
    const mid = n >> 1;
    await time("edit", K, (i) => impl.edit(mid + i), () => check(rows()[mid + K - 1].querySelector("a").textContent.endsWith(" !"), "edit"));
    const a = rows()[1], b = rows()[n - 2], tb = b.textContent;
    await time("swap", K + 1, () => impl.swap(1, n - 2), () => check(impl.keyed === false ? rows()[1].textContent === tb : rows()[1] === b && rows()[n - 2] === a, "swap"));
    const gone = rows()[mid], after = rows()[mid + K];
    await time("remove", K, () => impl.remove(mid), () => check(rows().length === n - K && (impl.keyed === false || (rows()[mid] === after && !gone.isConnected)), "remove"));
    await time("clear", 1, () => impl.clear(), () => check(rows().length === 0, "clear"));
  }
  const med = (xs) => { xs = xs.slice(3).sort((p, q) => p - q); return xs[xs.length >> 1]; };
  const outp = {};
  for (const k of Object.keys(times)) if (times[k].length) outp[k] = med(times[k]);
  return outp;
};

const browser = await chromium.launch();
const results = {};
for (const name of impls) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(name, "page error:", e.message));
  await page.setContent('<!doctype html><body><div id="app"></div></body>');
  await page.addScriptTag({ path: resolve(out, name + ".js") });
  try {
    results[name] = await page.evaluate(scenario, { n, reps });
  } catch (e) {
    results[name] = { error: String(e.message).split("\n")[0] };
  }
  await page.close();
}
await browser.close();
const keys = ["create", "edit", "swap", "remove", "clear"];
console.log(`rows=${n} reps=${reps} load=${os.loadavg().map((x) => x.toFixed(1)).join(" ")}  (ms, median)`);
console.log("impl".padEnd(12), ...keys.map((k) => k.padStart(9)));
for (const [name, r] of Object.entries(results))
  console.log(name.padEnd(12), ...(r.error ? [r.error] : keys.map((k) => r[k].toFixed(3).padStart(9))));
writeFileSync(resolve(out, `result-${n}-${Date.now()}.json`), JSON.stringify({ n, reps, load: os.loadavg(), results }));
