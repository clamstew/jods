// node build.mjs && node burst.mjs: many writes at once, as an animation does. 300 objects, 4 writes each, two computed sums, an element that draws once a frame
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; const { chromium } = createRequire((process.env.LAB_MODULES || "/tmp/jods-bench") + "/package.json")("playwright-core");
const b = await chromium.launch({ executablePath: process.env.CHROME || "/opt/pw-browsers/chromium" }), here = new URL(".", import.meta.url), res = {}, med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (let round = 0; round < 5; round++) for (const lib of ["v45", "five"]) for (const batched of [true, false]) {
  const p = await b.newPage(); await p.route("http://localhost:9/**", (r) => (r.request().url().endsWith("lib.mjs") ? r.fulfill({ contentType: "text/javascript", body: readFileSync(new URL(lib + ".production.mjs", here), "utf8").replace(/^globalThis.HTMLElement.*/m, "") }) : r.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }))); await p.goto("http://localhost:9/");
  const ms = await p.evaluate(async (batched) => {
    const { store, computed, batch, html, JodsElement, define } = await import("/lib.mjs"), s = store({ dots: Array.from({ length: 300 }, (_, i) => ({ id: i, x: i, y: i, vx: 1, vy: 1 })), tick: 0 });
    const speed = computed(() => s.dots.reduce((a, d) => a + Math.hypot(d.vx, d.vy), 0)), energy = computed(() => s.dots.reduce((a, d) => a + d.vx * d.vx + d.vy * d.vy, 0));
    define("the-numbers", class extends JodsElement { render() { return html`${speed().toFixed(1)} ${energy().toFixed(1)}`; } });
    define("the-dots", class extends JodsElement { update() { this.f ||= requestAnimationFrame(() => { this.f = 0; super.update(); }); } render() { let n = 0; for (const d of s.dots) n += d.x + d.y; return html`${n}`; } });
    document.body.append(document.createElement("the-numbers"), document.createElement("the-dots")); await new Promise((r) => setTimeout(r, 50));
    const step = () => { for (const d of s.dots) (d.vx += 0.01), (d.vy += 0.01), (d.x += d.vx), (d.y += d.vy); s.tick++; }; let all = 0;
    for (let i = 0; i < 80; i++) { const t = performance.now(); batched ? batch(s, step) : step(); await 0; await 0; await 0; if (i > 19) all += performance.now() - t; await new Promise(requestAnimationFrame); }
    return all / 60; }, batched);
  (res[lib + (batched ? ", with batch()" : ", without")] ||= []).push(ms); await p.close(); }
for (const k in res) console.log(k.padEnd(22), med(res[k]).toFixed(2), "ms for one step"); await b.close();
