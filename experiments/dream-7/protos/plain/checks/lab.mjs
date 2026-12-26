// Pages for the measurements: `page(source)` opens a bundle in a new page of a real Chrome.
import { createRequire } from "node:module"; import { resolve } from "node:path"; import { createServer } from "node:http";
const need = createRequire("/tmp/jods-bench/package.json"), { build } = need("esbuild"), { chromium } = need("playwright-core");
export const root = resolve(import.meta.dirname, "..");
export const bundle = async (source, mode = "production") => (await build({ stdin: { contents: source, resolveDir: root, loader: "ts" }, bundle: true, minify: mode === "production", format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": JSON.stringify(mode) }, conditions: [mode], alias: { plain: resolve(root, "lib/index.ts"), jods: "jods-main", "jods/element": "jods-main/element", "jods/html": "jods-main/html" }, nodePaths: ["/tmp/jods-bench/node_modules"], jsx: "automatic", jsxImportSource: "preact" })).outputFiles[0].text;
export const start = async () => {
  const browser = await chromium.launch({ channel: "chrome" }), server = createServer(async (q, r) => {
    const u = new URL(q.url, "http://x"); if (u.pathname === "/slow") { await new Promise((d) => setTimeout(d, +u.searchParams.get("ms"))); r.setHeader("content-type", "application/json"); return r.end('{"n":1}'); }
    r.setHeader("content-type", "text/html"); r.end(`<!doctype html><style>td{padding:2px 8px}x-cell{display:block}</style><body><div id="app"></div></body>`); });
  await new Promise((d) => server.listen(0, "127.0.0.1", d)); const url = `http://127.0.0.1:${server.address().port}/`;
  return { browser, url, close: async () => { await browser.close(); server.closeAllConnections(); server.close(); },
    page: async (source, { mode, context } = {}) => { const page = await (context ?? browser).newPage(); page.errors = []; page.on("pageerror", (e) => page.errors.push(e.message)); page.on("console", (m) => /error|warning/.test(m.type()) && page.errors.push(m.text())); await page.goto(url); await page.addScriptTag({ type: "module", content: await bundle(source, mode) }); await page.waitForTimeout(100); return page; } };
};
/** Share of one core that the main thread of the page is busy, over `ms`. */
export const busy = async (page, ms) => { const c = await page.context().newCDPSession(page); await c.send("Performance.enable", { timeDomain: "threadTicks" }); const at = async () => Object.fromEntries((await c.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value])); const a = await at(); await new Promise((d) => setTimeout(d, ms)); const b = await at(), t = b.Timestamp - a.Timestamp; await c.detach(); return { task: (100 * (b.TaskDuration - a.TaskDuration)) / t, script: (100 * (b.ScriptDuration - a.ScriptDuration)) / t }; };
export const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
