// small pages: page(script, async p => ...)
import http from "node:http"; import fs from "node:fs"; import { createRequire } from "node:module"; const require = createRequire("/x/"); export const { chromium, firefox, webkit } = require("playwright");
const dist = process.env.DIST || new URL("../u1/dist", import.meta.url).pathname;
const im = JSON.stringify({ imports: Object.fromEntries(["element", "html", "history", "persist", "live", "i18n", "h", "list", "web"].map(k => [`jods/${k}`, `/dist/${k}.js`]).concat([["jods", "/dist/index.js"]])) });
export async function pages(scripts, run, kind = chromium) {
  const server = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u.startsWith("/dist/")) { r.setHeader("content-type", "text/javascript"); return r.end(fs.readFileSync(dist + u.slice(5))); } const s = scripts[u.slice(1)]; r.setHeader("content-type", "text/html"); r.end(s == null ? "" : `<!doctype html><script type="importmap">${im}</script><body><div id="app"></div><script type="module">import { store, computed, json, onUpdate } from "jods"; import { JodsElement, define } from "jods/element"; import { html, render } from "jods/html"; ${s}\nwindow.ready = 1;</script>`); });
  await new Promise(ok => server.listen(0, ok)); const b = await kind.launch(); const ctx = await b.newContext(); 
  const open = async name => { const p = await ctx.newPage(); p.on("console", m => console.log("   console", m.text().slice(0, 300))); p.on("pageerror", e => console.log("   ERR", e.message)); await p.goto(`http://localhost:${server.address().port}/${name}`); await p.waitForFunction(() => window.ready); return p; };
  try { await run(open, ctx); } finally { await b.close(); server.close(); }
}
