// How it scales: a page that rests, one look, one edit, 300 components that change 60 times a second, typing in a long saved list.
import { readFileSync } from "node:fs"; import { resolve } from "node:path"; import { busy, median, root, start } from "./lab.mjs";
const only = process.argv[2] ?? "rest,300,typing", lab = await start(), f = (x) => (x < 10 ? x.toFixed(2) : x.toFixed(1)).padStart(7);
const rows = {
  plain: `import { draw, html, show } from "plain"; let rows = [], n = 0; show("#app", () => html\`<table>\${rows.map((row) => html\`<tr key=\${row.id} class=\${row.on ? "on" : ""}><td>\${row.id}</td><td>\${row.label}</td><td><button @click=\${() => rows.splice(rows.indexOf(row), 1)}>x</button></td></tr>\`)}</table>\`);
    window.app = { set: (all) => { rows = all; }, edit: (i) => { rows[i].label += "!"; }, draw };`,
  "plain, memo per 100": `import { draw, html, memo, show } from "plain"; let rows = [], v = []; const part = (at) => memo([v[at / 100], rows.length], () => rows.slice(at, at + 100).map((row) => html\`<tr key=\${row.id} class=\${row.on ? "on" : ""}><td>\${row.id}</td><td>\${row.label}</td><td><button @click=\${() => rows.splice(rows.indexOf(row), 1)}>x</button></td></tr>\`));
    show("#app", () => html\`<table>\${v.map((_, i) => html\`<tbody>\${part(i * 100)}</tbody>\`)}</table>\`); window.app = { set: (all) => { rows = all; v = Array.from({ length: Math.ceil(all.length / 100) }, () => 0); }, edit: (i) => { rows[i].label += "!"; v[Math.floor(i / 100)]++; }, draw };`,
  "lit-html": `import { html, render } from "lit-html"; import { repeat } from "lit-html/directives/repeat.js"; let rows = []; const draw = () => render(html\`<table>\${repeat(rows, (row) => row.id, (row) => html\`<tr class=\${row.on ? "on" : ""}><td>\${row.id}</td><td>\${row.label}</td><td><button @click=\${() => rows.splice(rows.indexOf(row), 1)}>x</button></td></tr>\`)}</table>\`, document.querySelector("#app"));
    window.app = { set: (all) => { rows = all; draw(); }, edit: (i) => { rows[i].label += "!"; }, draw };`,
  jods: `import { store } from "jods"; import { JodsElement, define } from "jods/element"; import { html } from "jods/html"; const s = store({ rows: [] }); class App extends JodsElement { render() { return html\`<table>\${s.rows.map((row) => html\`<tr key=\${row.id} class=\${row.on ? "on" : ""}><td>\${row.id}</td><td>\${row.label}</td><td><button @click=\${() => s.rows.splice(s.rows.indexOf(row), 1)}>x</button></td></tr>\`)}</table>\`; } } define("x-app", App); document.querySelector("#app").append(document.createElement("x-app"));
    window.app = { set: (all) => { s.rows = all; }, edit: (i) => { s.rows[i].label += "!"; }, draw() {} };`,
};
if (only.includes("rest")) {
  console.log("rows                          one look, nothing new   one edit    resting: % of a core (script)");
  for (const count of [1000, 10000]) for (const [name, source] of Object.entries(rows)) {
    const page = await lab.page(source);
    const r = await page.evaluate(async (count) => {
      const wait = (ms) => new Promise((d) => setTimeout(d, ms)); app.set(Array.from({ length: count }, (_, i) => ({ id: i + 1, label: "row " + i, on: false }))); app.draw(); await wait(300);
      const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], look = [], edit = [];
      for (let i = 0; i < 25; i++) { await wait(5); let t = performance.now(); app.draw(); look.push(performance.now() - t); await wait(5); t = performance.now(); app.edit(i * 7); app.draw(); await null; await null; await null; edit.push(performance.now() - t); }
      return { look: mid(look), edit: mid(edit), right: [...document.querySelectorAll("tr")].filter((r) => r.textContent.includes("!")).length === 25 };
    }, count);
    await page.waitForTimeout(3000); const b = await busy(page, 6000);
    console.log(`${String(count).padStart(6)} ${name.padEnd(20)} ${f(r.look)} ms            ${f(r.edit)} ms  ${f(b.task)} (${f(b.script).trim()})${r.right ? "" : "  WRONG PAGE"}`); await page.close();
  }
  const page = await lab.page(readFileSync(resolve(root, "apps/counter/main.ts"), "utf8")); await page.waitForTimeout(3000); const b = await busy(page, 10000); console.log(`       counter app, resting ${f(b.task)} (${f(b.script).trim()})`); await page.close();
  const blank = await lab.page("let n = 0; const f = () => { n++; requestAnimationFrame(f); }; f();"); const c = await busy(blank, 5000); console.log(`       an empty requestAnimationFrame loop ${f(c.task)} (${f(c.script).trim()})`); await blank.close();
}
const cells = `const data = Array.from({ length: 300 }, (_, i) => ({ id: i, name: "Part " + i, value: 0, open: false }));`;
const run = (each) => `let t = 0; window.go = () => setInterval(() => { ${each ? "for (const d of S) d.value = t % 100;" : "S[t % 300].value = t % 100;"} t++; }, 1000 / 60);`;
const small = (each) => ({
  "plain, one root": `import { html, show } from "plain"; ${cells} const S = data; const cell = (d) => html\`<div class=cell key=\${d.id}><b>\${d.name}</b> <i style="width: \${d.value}px">\${d.value}</i><button @click=\${() => d.open = !d.open}>\${d.open ? "-" : "+"}</button></div>\`; show("#app", () => S.map(cell)); ${run(each)}`,
  "plain, 300 elements": `import { html, show } from "plain"; ${cells} const S = data; customElements.define("x-cell", class extends HTMLElement { connectedCallback() { const { d } = this; show(this, () => html\`<b>\${d.name}</b> <i style="width: \${d.value}px">\${d.value}</i><button @click=\${() => d.open = !d.open}>\${d.open ? "-" : "+"}</button>\`); } }); show("#app", () => S.map((d) => html\`<x-cell key=\${d.id} .d=\${d}></x-cell>\`)); ${run(each)}`,
  "lit-html, one root": `import { html, render } from "lit-html"; import { repeat } from "lit-html/directives/repeat.js"; ${cells} const S = data; const cell = (d) => html\`<div class=cell><b>\${d.name}</b> <i style="width: \${d.value}px">\${d.value}</i><button @click=\${() => d.open = !d.open}>\${d.open ? "-" : "+"}</button></div>\`; const draw = () => render(html\`\${repeat(S, (d) => d.id, cell)}\`, document.querySelector("#app")); draw(); ${run(each).replace("t++;", "t++; draw();")}`,
  "jods, 300 elements": `import { store } from "jods"; import { JodsElement, define } from "jods/element"; import { html } from "jods/html"; ${cells} const box = store({ all: data }), S = box.all; define("x-cell", class extends JodsElement { static props = { d: null }; render() { const { d } = this; return d && html\`<b>\${d.name}</b> <i style="width: \${d.value}px">\${d.value}</i><button @click=\${() => d.open = !d.open}>\${d.open ? "-" : "+"}</button>\`; } }); define("x-app", class extends JodsElement { render() { return html\`\${box.all.map((d) => html\`<x-cell key=\${d.id} .d=\${d}></x-cell>\`)}\`; } }); document.querySelector("#app").append(document.createElement("x-app")); ${run(each)}`,
  "Preact with signals": `import { h, render } from "preact"; import { signal } from "@preact/signals"; ${cells} const S = data.map((d) => { const v = signal(0), o = signal(false); return { ...d, v, o, set value(x) { v.value = x; } }; }); const Cell = ({ d }) => h("div", null, h("b", null, d.name), " ", h("i", { style: "width: " + d.v.value + "px" }, d.v.value), h("button", { onClick: () => d.o.value = !d.o.value }, d.o.value ? "-" : "+")); render(h("div", null, S.map((d) => h(Cell, { key: d.id, d }))), document.querySelector("#app")); ${run(each)}`,
});
if (only.includes("300")) for (const each of [false, true]) {
  console.log(`300 components, 60 times a second ${each ? "all of them change" : "one of them changes"}: % of a core, in brackets the script. Frames a second`);
  const all = {}; for (let round = 0; round < 3; round++) for (const [name, source] of Object.entries(small(each))) { const page = await lab.page(source); await page.evaluate(() => { go(); let n = 0; const f = () => { n++; requestAnimationFrame(f); }; f(); window.frames60 = () => n; }); await page.waitForTimeout(500); const from = await page.evaluate(() => [frames60(), performance.now()]), b = await busy(page, 3000), to = await page.evaluate(() => [frames60(), performance.now()]); const right = await page.evaluate(() => [...document.querySelectorAll("i")].filter((e) => e.textContent !== "0").length > 100 && document.querySelectorAll("i").length === 300); (all[name] ??= []).push({ ...b, fps: ((to[0] - from[0]) * 1000) / (to[1] - from[1]), right }); if (page.errors.length) console.log(name, page.errors[0]); await page.close(); }
  for (const [name, r] of Object.entries(all)) console.log(`  ${name.padEnd(22)} ${f(median(r.map((x) => x.task)))} (${f(median(r.map((x) => x.script))).trim()})  ${median(r.map((x) => x.fps)).toFixed(0)} fps${r.every((x) => x.right) ? "" : "  WRONG PAGE"}`);
}
if (only.includes("typing")) {
  console.log("Packing list app, a letter typed into a name in the middle: ms of script for each letter (the frame after it costs the browser the same with all)");
  for (const count of [20, 1000, 3000]) for (const name of ["plain", "base-lit-html", "base-jods"]) {
    const context = await lab.browser.newContext(), first = await context.newPage(); await first.goto(lab.url); const item = (i) => ({ id: "i" + i, name: "Thing " + i, packed: false }), items = Array.from({ length: count }, (_, i) => item(i));
    await first.evaluate(([name, items]) => { localStorage["packing-list"] = JSON.stringify(name === "base-lit-html" ? items : { items }); }, [name, items]); await first.close();
    const { build } = (await import("node:module")).createRequire("/tmp/jods-bench/package.json")("esbuild");
    const conf = JSON.parse(readFileSync(resolve(root, "..", name, "yard.json"), "utf8")), code = (await build({ entryPoints: [resolve(root, "..", name, "apps/packing/main.ts")], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], alias: Object.fromEntries(Object.entries(conf.alias ?? {}).map(([k, v]) => [k, resolve(root, "..", name, v)])), logLevel: "error", nodePaths: ["/tmp/jods-bench/node_modules"] })).outputFiles[0].text;
    const page = await context.newPage(); await page.goto(lab.url); await page.addScriptTag({ type: "module", content: code }); const field = page.getByTestId("name").nth(count / 2); await field.waitFor({ timeout: 20000 }).catch(() => {}); await field.focus(); await page.keyboard.type("warm up"); await page.waitForTimeout(500);
    const cdp = await context.newCDPSession(page); await cdp.send("Performance.enable", { timeDomain: "threadTicks" }); const task = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;
    const ms = await page.evaluate(async () => { const el = document.activeElement, all = []; for (let i = 0; i < 20; i++) { await new Promise((d) => setTimeout(d, 20)); const t = performance.now(); el.setRangeText("x", 3, 3, "end"); el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" })); for (let k = 0; k < 9; k++) await null; all.push(performance.now() - t); } return all.sort((a, b) => a - b)[10]; });
    const saved = await page.evaluate(() => localStorage["packing-list"].includes("xxxxxxxx")); const b = (await page.waitForTimeout(2000), await busy(page, 4000));
    console.log(`${String(count).padStart(6)} ${name.padEnd(14)} ${f(ms)} ms   resting ${f(b.task)} %   ${saved ? "saved with each letter" : "not saved during the event (plain: at the next look, the others: when the field is left)"}`); await context.close();
  }
}
await lab.close();
