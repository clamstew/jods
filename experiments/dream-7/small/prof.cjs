// CPU profile of "select one of 10,000 rows": prof.cjs <idea folder with yard.json> [select|edit]
const { chromium } = require("playwright"), path = require("path"), fs = require("fs"); const { build } = require("/tmp/jods-bench/node_modules/esbuild");
(async () => {
  const p = path.resolve(process.argv[2]), what = process.argv[3] || "select", conf = JSON.parse(fs.readFileSync(p + "/yard.json", "utf8"));
  const alias = Object.fromEntries(Object.entries(conf.alias || {}).map(([k, v]) => [k, path.resolve(p, v)]));
  const js = (await build({ entryPoints: [p + "/apps/rows/main.js"], bundle: true, format: "esm", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], alias })).outputFiles[0].text;
  const b = await chromium.launch(), page = await b.newPage(); await page.setContent("<!doctype html><body></body>"); await page.addScriptTag({ content: js, type: "module" }); await page.waitForFunction(() => window.app);
  await page.evaluate(async () => { app.set(Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, label: "acorn " + i }))); await new Promise((r) => setTimeout(r, 500)); for (let i = 0; i < 30; i++) { app.select(i + 1); await new Promise((r) => setTimeout(r)); } });
  const c = await page.context().newCDPSession(page); await c.send("Profiler.enable"); await c.send("Profiler.setSamplingInterval", { interval: 100 }); await c.send("Profiler.start");
  const ms = await page.evaluate(async (what) => { let sum = 0; for (let i = 0; i < 60; i++) { const t = performance.now(); what === "select" ? app.select(100 + i) : app.edit(100 + i); await new Promise((d) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = d; port2.postMessage(0); }); sum += performance.now() - t; await new Promise((r) => setTimeout(r)); } return sum / 60; }, what);
  const { profile } = await c.send("Profiler.stop"), self = {}; const by = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, i) => { const f = by.get(id).callFrame, k = (f.functionName || "(anonymous)") + ":" + (f.lineNumber + 1); self[k] = (self[k] || 0) + profile.timeDeltas[i]; });
  const lines = js.split("\n"); console.log(path.basename(p), what, ms.toFixed(1), "ms each");
  Object.entries(self).filter(([k]) => !/idle|program/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([k, v]) => console.log((v / 60000).toFixed(2).padStart(7), k.padEnd(26), (lines[+k.split(":")[1] - 1] || "").trim().slice(0, 90)));
  await b.close();
})();
