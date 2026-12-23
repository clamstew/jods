// node bench/browser.mjs <folder with builds> [rounds]
// Expects v5/, main/, next/ (jods builds) and sig/ (Preact) in that folder.
import http from "node:http";
import fs from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const [root, rounds = "15", sizes = "1000,10000"] = process.argv.slice(2);
const srv = http.createServer((q, r) => {
  if (q.url === "/") return r.setHeader("content-type", "text/html"), r.end(`<!doctype html><script type="importmap">{"imports":{
    "preact":"/sig/node_modules/preact/dist/preact.mjs","preact/hooks":"/sig/node_modules/preact/hooks/dist/hooks.mjs",
    "@preact/signals-core":"/sig/node_modules/@preact/signals-core/dist/signals-core.mjs","@preact/signals":"/sig/node_modules/@preact/signals/dist/signals.mjs"}}</script><body></body>`);
  try { r.setHeader("content-type", "text/javascript"); r.end(fs.readFileSync(root + q.url)); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const browser = await chromium.launch();
const results = {};
for (const name of ["jods 3.4", "v5, today's html", "v5, html from open PRs", "v5, same + key=", "plain array, no store", "Preact hooks", "Preact hooks + memo", "Preact Signals"]) {
  const page = await browser.newPage(); // a fresh page, so no variant warms up another
  page.on("pageerror", (e) => console.log("ERROR", name, e.message));
  await page.goto("http://localhost:" + srv.address().port);
  results[name] = await page.evaluate(async ([name, rounds, sizes]) => {
    const data = (n, r) => Array.from({ length: n }, (_, id) => ({ id, label: `row ${id} ${r}`, n: 0, done: false }));
    const template = (html) => (r) => html`<tr class=${r.done ? "done" : ""}><td>${r.id}</td><td>${r.label}</td><td>${r.n}</td><td><button>x</button></td></tr>`;
    const tick = async () => { for (let i = 0; i < 5; i++) await null; };
    let make;
    if (name === "jods 3.4") {
      const [{ store }, { JodsElement }, { html }] = await Promise.all([import("/main/index.js"), import("/main/element.js"), import("/main/html.js")]);
      const T = template(html);
      let tag = 0;
      make = async (box, rows) => {
        const s = store({ rows });
        const t = "x-" + ++tag;
        customElements.define(t, class extends JodsElement { render() { return html`<table><tbody>${s.rows.map(T)}</tbody></table>`; } });
        box.append(document.createElement(t));
        return { edit: (i, v) => (s.rows[i].label = v), swap: () => ([s.rows[1], s.rows[s.rows.length - 2]] = [s.rows[s.rows.length - 2], s.rows[1]]), remove: () => s.rows.shift(), ten: (v) => { for (let i = 0; i < s.rows.length; i += 10) s.rows[i].label = v; } };
      };
    } else if (name.startsWith("v5") || name.startsWith("plain")) {
      const [{ store, view, change }, { html, render }] = await Promise.all([import("/v5/v5.js"), import(name.includes("today") ? "/main/html.js" : "/next/html.js")]);
      const plainT = template(html);
      const T = name.includes("key=") ? (r) => html`<tr key=${r.id} class=${r.done ? "done" : ""}><td>${r.id}</td><td>${r.label}</td><td>${r.n}</td><td><button>x</button></td></tr>` : plainT;
      const draw = (box) => (s) => render(box, html`<table><tbody>${s.rows.map(T)}</tbody></table>`);
      make = async (box, rows) => {
        const isPlain = name.startsWith("plain");
        const s = isPlain ? { rows } : store({ rows });
        if (isPlain) draw(box)(s); else view(s, draw(box));
        const then = (fn) => (...a) => { if (isPlain) { fn(...a); draw(box)(s); } else change(s, () => fn(...a)); };
        return { edit: then((i, v) => (s.rows[i].label = v)), swap: then(() => { const [a, b] = [s.rows[1], s.rows[s.rows.length - 2]]; s.rows[1] = b; s.rows[s.rows.length - 2] = a; }), remove: then(() => s.rows.shift()), ten: then((v) => { for (let i = 0; i < s.rows.length; i += 10) s.rows[i].label = v; }) };
      };
    } else {
      const { h, render } = await import("preact");
      const sig = name.includes("Signals") && (await import("@preact/signals"));
      const { useState } = await import("preact/hooks");
      const plainRow = ({ r }) => h("tr", { class: (sig ? r.done.value : r.done) ? "done" : "" }, h("td", null, r.id), h("td", null, r.label), h("td", null, r.n), h("td", null, h("button", null, "x")));
      const { options, Component } = await import("preact");
      class MemoRow extends Component { shouldComponentUpdate(next) { return next.r !== this.props.r; } render(p) { return plainRow(p); } }
      const Row = name.includes("memo") ? MemoRow : plainRow;
      options.debounceRendering = (fn) => queueMicrotask(fn);
      make = async (box, rows) => {
        if (sig) {
          const list = sig.signal(rows.map((r) => ({ id: r.id, label: sig.signal(r.label), n: sig.signal(r.n), done: sig.signal(r.done) })));
          render(h(() => h("table", null, h("tbody", null, list.value.map((r) => h(Row, { key: r.id, r }))))), box);
          return { edit: (i, v) => (list.value[i].label.value = v), swap: () => { const l = list.value.slice(); [l[1], l[l.length - 2]] = [l[l.length - 2], l[1]]; list.value = l; }, remove: () => (list.value = list.value.slice(1)), ten: (v) => sig.batch(() => { for (let i = 0; i < list.value.length; i += 10) list.value[i].label.value = v; }) };
        }
        let set;
        render(h(() => { const [l, s] = useState(rows); set = s; return h("table", null, h("tbody", null, l.map((r) => h(Row, { key: r.id, r })))); }), box);
        return { edit: (i, v) => set((l) => l.map((r, j) => (j === i ? { ...r, label: v } : r))), swap: () => set((l) => { l = l.slice(); [l[1], l[l.length - 2]] = [l[l.length - 2], l[1]]; return l; }), remove: () => set((l) => l.slice(1)), ten: (v) => set((l) => l.map((r, j) => (j % 10 ? r : { ...r, label: v }))) };
      };
    }
    const med = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2);
    const out = {};
    for (const n of sizes) {
      const times = {};
      const time = async (key, fn) => { const t = performance.now(); const x = await fn(); await tick(); (times[key] ??= []).push(performance.now() - t); return x; };
      for (let r = 0; r < rounds; r++) {
        const box = document.createElement("div");
        document.body.append(box);
        const rows = data(n, r);
        const cells = () => [...box.querySelectorAll("tr")].map((tr) => tr.children[1].textContent);
        const app = await time("first render", () => make(box, rows));
        if (cells().length !== n) throw new Error(name + ": first render");
        for (let i = 0; i < 5; i++) await time("edit one", () => app.edit(n / 2 + i, "edit " + i));
        if (cells()[n / 2 + 4] !== "edit 4") throw new Error(name + ": edit");
        await time("edit every 10th", () => app.ten("ten"));
        await time("swap two", () => app.swap());
        if (cells()[1] !== `row ${n - 2} ${r}`) throw new Error(name + ": swap " + cells()[1]);
        await time("remove first", () => app.remove());
        if (cells().length !== n - 1 || cells()[0] !== `row ${n - 2} ${r}`) throw new Error(name + ": remove");
        box.remove();
        await new Promise((r) => setTimeout(r));
      }
      for (const k in times) out[`${n / 1000}k ${k}`] = med(times[k]);
    }
    return out;
  }, [name, Number(rounds), sizes.split(",").map(Number)]);
  await page.close();
}
console.table(results);
await browser.close();
srv.close();
