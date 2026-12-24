// node shared/mem.mjs <variant,...>: bytes per row of the table app after 5,000 rows (JS heap, and the browser's own objects), after gc.
import { execFileSync } from "node:child_process"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const lab = join(dirname(fileURLToPath(import.meta.url)), ".."), need = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json")), { chromium } = need("playwright-core");
const b = await chromium.launch({ executablePath: process.env.CHROME || "/opt/pw-browsers/chromium" }), out = join(process.argv[3], "mem-bundle.js"), N = 5000;
console.log("bytes per row".padEnd(20), "JS heap".padStart(8), "embedder".padStart(9));
for (const v of process.argv[2].split(",")) {
  execFileSync(process.execPath, [join(lab, "lab.mjs"), "size", v], { env: { ...process.env, OUT: out } });
  const p = await b.newPage(), cdp = await p.context().newCDPSession(p);
  await p.addScriptTag({ type: "module", content: readFileSync(out, "utf8") }); await p.waitForFunction(() => window.app);
  const used = async () => { for (let i = 0; i < 3; i++) await cdp.send("HeapProfiler.collectGarbage"); return cdp.send("Runtime.getHeapUsage"); };
  const fill = (n) => p.evaluate(async (n) => { app.set(Array.from({ length: n }, (_, i) => ({ id: i + 1, label: "nut " + i }))); await new Promise((r) => setTimeout(r, 200)); }, n);
  await fill(3); const one = await used(); await fill(N); const two = await used();
  const count = await p.evaluate(() => document.querySelectorAll("button").length); if (count !== N) throw new Error(v + ": " + count + " rows");
  const per = (k) => String(Math.round((two[k] - one[k]) / N));
  console.log(v.padEnd(20), per("usedSize").padStart(8), per("embedderHeapUsedSize").padStart(9)); await p.close();
}
await b.close();
