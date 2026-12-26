// The weak place of "each write draws every component": the packing list with 1,000 rows, each a component of its own. many.mjs <variant>... with bundles of bytes.mjs (OUT=dir)
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { createServer } from "node:http";
const [out, ...variants] = process.argv.slice(2), g = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), { chromium } = createRequire(import.meta.url)(createRequire(import.meta.url).resolve("playwright", { paths: [g] }));
const server = createServer((q, s) => { const js = q.url.endsWith(".js"); s.setHeader("content-type", js ? "text/javascript" : "text/html"); s.end(js ? readFileSync(out + q.url) : `<!doctype html><meta charset="UTF-8"><body><div id="app"></div><script type="module" src="${q.url}-packing.js"></script></body>`); }).listen(0);
const b = await chromium.launch(), all = {};
for (let round = 0; round < 5; round++) for (const v of variants) {
  const c = await b.newContext(), p = await c.newPage(); await p.addInitScript(() => localStorage.setItem("packing-list", JSON.stringify({ items: Array.from({ length: 1000 }, (_, i) => ({ id: "i" + i, name: "thing " + i, packed: false })) })));
  await p.goto(`http://localhost:${server.address().port}/${v}`); await p.waitForSelector("item-row input");
  const r = await p.evaluate(async () => {
    const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], run = async (n, f) => { const t = []; for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 5)); const a = performance.now(); f(i); await 0; await 0; await 0; document.body.offsetHeight; t.push(performance.now() - a); } return mid(t); };
    const boxes = document.querySelectorAll("item-row [type=checkbox]"), field = document.querySelector("form input"); if (boxes.length !== 1000) throw Error("rows");
    const shown = document.querySelector("[data-testid=left]"), old = shown.textContent;
    const tick = await run(20, (i) => boxes[i * 7].click()); if (shown.textContent === old) throw Error("not drawn");
    return { tick, type: await run(20, (i) => { field.value = "x".repeat(i + 1); field.dispatchEvent(new Event("input", { bubbles: true })); }), draft: await run(20, (i) => { const f = boxes[i].nextElementSibling; f.value = "y" + i; f.dispatchEvent(new Event("input", { bubbles: true })); }) };
  });
  for (const k in r) ((all[v] ??= {})[k] ??= []).push(r[k]); await c.close();
}
for (const v of variants) console.log(v.padEnd(12), Object.entries(all[v]).map(([k, a]) => `${k} ${a.sort((x, y) => x - y)[2].toFixed(1)} ms (${a[0].toFixed(1)}-${a.at(-1).toFixed(1)})`).join("  "));
await b.close(); server.close();
