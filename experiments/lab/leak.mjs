// node leak.mjs <variant,...>: does a store that stays keep elements, subscribers and computed values that are gone?
import { execFileSync } from "node:child_process"; import { createRequire } from "node:module"; import { join, dirname } from "node:path"; import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), need = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json")), { build } = need("esbuild"), { chromium } = need("playwright-core");
const app = `import { store } from "jods"; import { computed } from "jods/computed"; import { JodsElement, define } from "jods/element"; import { html } from "jods/html";
const s = store({ big: Object.fromEntries(Array.from({ length: 100 }, (_, i) => ["k" + i, i])), rows: [{ n: 1 }] });
define("x-a", class extends JodsElement { pad = new Array(1000).fill(1.5); render() { return html\`<b>\${s.big.k1}\${s.rows[0].n}</b>\`; } });
window.go = { async elements() { const box = document.createElement("div"); document.body.append(box); for (let i = 0; i < 1000; i++) box.append(document.createElement("x-a")); await 0; box.remove(); },
  async subscribers() { for (let i = 0; i < 1000; i++) { const pad = new Array(1000).fill(1.5); s.subscribe(() => (pad[0], s.big.k2))(); } },
  async computeds() { for (let i = 0; i < 1000; i++) { const pad = new Array(1000).fill(1.5); computed(() => (pad[0], s.big.k3))(); } },
  async computedRead() { for (let i = 0; i < 1000; i++) { const pad = new Array(1000).fill(1.5), c = computed(() => (pad[0], s.big.k3)); s.subscribe(() => c())(); } },
  async thenOneWrite() { s.big.k1++; s.big.k2++; s.big.k3++; s.rows[0].n++; await 0; } };`;
const b = await chromium.launch({ executablePath: process.env.CHROME || "/opt/pw-browsers/chromium" });
for (const v of process.argv[2].split(",")) { const src = v === "jods" ? join(here, "../../src") : join(here, "v", v, "src");
  const js = (await build({ stdin: { contents: app, resolveDir: here }, bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" }, plugins: [{ name: "a", setup(b) { b.onResolve({ filter: /^jods/ }, (a) => ({ path: join(src, a.path === "jods" ? "index.ts" : a.path.slice(5) + "/index.ts") })); } }] })).outputFiles[0].text;
  const p = await b.newPage(), cdp = await p.context().newCDPSession(p); await p.addScriptTag({ type: "module", content: js }); await p.waitForFunction(() => window.go);
  const used = async () => { for (let i = 0; i < 4; i++) await cdp.send("HeapProfiler.collectGarbage"); return (await cdp.send("Runtime.getHeapUsage")).usedSize / 1e6; };
  const out = []; let last = await used(); for (const k of ["elements", "subscribers", "computeds", "computedRead", "thenOneWrite"]) { await p.evaluate((k) => go[k](), k); const now = await used(); out.push(k + " " + (now - last).toFixed(2)); last = now; }
  console.log(v.padEnd(8), "MB kept after 1,000 of each (8 MB would be all):", out.join(", ")); await p.close(); }
await b.close();
