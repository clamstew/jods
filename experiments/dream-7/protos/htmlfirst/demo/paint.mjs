// Slow 4G (150 ms, 1.6 Mbit/s) and a processor four times slower: when does the page show something, and when does its button work?
import { createServer } from "node:http"; import { gzipSync } from "node:zlib"; import { readFileSync, existsSync } from "node:fs"; import { chromium, bundle } from "./browser.mjs"; import { resolve } from "node:path";
const root = resolve(import.meta.dirname, "../.."), rounds = Number(process.argv[2] ?? 7);
const jods = Object.fromEntries(Object.entries(JSON.parse(readFileSync(root + "/base-jods/yard.json")).alias).map(([k, v]) => [k, resolve(root, "base-jods", v)]));
const pages = {}; const shell = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>App</title></head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>`;
for (const app of ["packing", "orders"]) for (const [name, more] of [["htmlfirst", {}], ["base-lit-html", { alias: {} }], ["base-jods", { alias: jods }]]) {
  const dir = `${root}/${name}/apps/${app}`; pages[`${app} ${name}`] = { js: gzipSync(await bundle(dir + "/main.ts", false, more), { level: 9 }), html: gzipSync(existsSync(dir + "/index.html") ? readFileSync(dir + "/index.html") : shell, { level: 9 }) };
}
const server = createServer((q, s) => { const [, key, file] = q.url.split("/"); const page = pages[decodeURIComponent(key)] ?? pages[decodeURIComponent((q.headers.referer ?? "").split("/")[3] ?? "")];
  if (!page) return s.writeHead(404).end(); const js = q.url.endsWith("main.js"); s.writeHead(200, { "content-type": js ? "text/javascript" : "text/html", "content-encoding": "gzip" }).end(js ? page.js : page.html); }).listen(0);
const browser = await chromium.launch(); const times = {};
for (let r = 0; r < rounds; r++) for (const key of Object.keys(pages)) {
  const context = await browser.newContext(); const page = await context.newPage(); const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => { const wait = () => { const field = document.querySelector('[data-testid="new-item"], [data-testid="search"]'); if (field) window.shown ??= performance.now(); const { left, send } = Object.fromEntries([...document.querySelectorAll("[data-testid]")].map((e) => [e.dataset.testid, e])); requestAnimationFrame(wait); }; wait(); });
  await page.goto(`http://localhost:${server.address().port}/${encodeURIComponent(key)}/`, { waitUntil: "load" });
  await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length && window.shown);
  const one = await page.evaluate(() => ({ fcp: performance.getEntriesByName("first-contentful-paint")[0].startTime, field: window.shown, ready: performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd }));
  for (const [k, v] of Object.entries(one)) ((times[key] ??= {})[k] ??= []).push(v); await context.close();
}
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [key, t] of Object.entries(times)) console.log(key.padEnd(24), "html", String(pages[key].html.length).padStart(4), "js", String(pages[key].js.length).padStart(5), "| first paint", median(t.fcp).toFixed(0).padStart(4), "| field there", median(t.field).toFixed(0).padStart(4), "| script done", median(t.ready).toFixed(0).padStart(4), `(${Math.min(...t.ready).toFixed(0)}-${Math.max(...t.ready).toFixed(0)})`);
await browser.close(); server.close();
