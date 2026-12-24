// node scale.mjs <variant,...>: CPU ms for one change with many readers. Needs the everyday API on jods (store, JodsElement).
import { execFileSync } from "node:child_process"; import { createRequire } from "node:module"; import { join, dirname } from "node:path"; import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), need = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json")), { build } = need("esbuild"), { chromium } = need("playwright-core");
const app = `import { store } from "jods"; import { JodsElement, define } from "jods/element"; import { html } from "jods/html";
const s = store({ rows: [], other: 0, selected: 0 }); window.s = s;
define("x-row", class extends JodsElement { static props = { row: null }; render({ row }) { return html\`<b>\${row.id}</b>\${row.label}<i>\${row.n}</i>\`; } });
define("x-rows", class extends JodsElement { render() { return html\`\${s.rows.map((row) => html\`<x-row key=\${row.id} .row=\${row}></x-row>\`)}\`; } });
define("x-list", class extends JodsElement { render() { const { selected } = s; return html\`<ul>\${s.rows.map((row) => html\`<li key=\${row.id} class=\${row.id === selected ? "on" : ""}>\${row.id} \${row.label} \${row.n}</li>\`)}</ul>\`; } });
define("x-one", class extends JodsElement { static props = { i: 0 }; render({ i }) { return html\`<b class=\${s.other}>\${i}</b>\`; } });
define("x-many", class extends JodsElement { render() { return html\`\${s.rows.map((row) => html\`<x-one key=\${row.id} .i=\${row.id}></x-one>\`)}\`; } });
window.tick = async () => { for (let i = 0; i < 20; i++) await null; };`;
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--js-flags=--expose-gc"] }), all = {}, list = process.argv[2].split(",");
const js = await Promise.all(list.map(async (v) => { const src = v === "jods" ? join(here, "../../src") : join(here, "v", v, "src");
  return (await build({ stdin: { contents: app, resolveDir: here }, bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" }, plugins: [{ name: "a", setup(b) { b.onResolve({ filter: /^jods/ }, (a) => ({ path: join(src, a.path === "jods" ? "index.ts" : a.path.slice(5) + "/index.ts") })); } }] })).outputFiles[0].text; }));
for (let r = 0; r < 3; r++) for (const [i, v] of r % 2 ? [...list.entries()].reverse() : list.entries()) for (const [tag, n] of [["x-rows", 1000], ["x-rows", 5000], ["x-many", 1000], ["x-many", 10000], ["x-list", 1000], ["x-list", 10000]]) {
  const p = await b.newPage(); await p.addScriptTag({ type: "module", content: js[i] }); await p.waitForFunction(() => window.tick); const cdp = await p.context().newCDPSession(p); await cdp.send("Performance.enable", { timeDomain: "threadTicks" });
  const cpu = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "ScriptDuration").value * 1000;
  await p.evaluate(async ([tag, n]) => { s.rows = Array.from({ length: n }, (_, i) => ({ id: i, label: "nut " + i, n: i })); document.body.append(document.createElement(tag)); await tick(); }, [tag, n]);
  for (const [name, fn] of [["one label", "(i) => { s.rows[i * 7].label += '!'; }"], ["a key nobody reads", "() => { s.selected++; }"], ...(tag === "x-many" ? [["the key all read", "() => { s.other++; }"]] : [])]) {
    const from = await cpu(); await p.evaluate(async (fn) => { const f = eval(fn); for (let i = 0; i < 20; i++) { f(i); await tick(); } }, fn); const t = ((await cpu()) - from) / 20;
    ((all[`${{ "x-rows": "an element per row", "x-list": "one element", "x-many": "elements that read one store key" }[tag]}, ${n} rows, ${name}`] ??= {})[v] ??= []).push(t); }
  await p.close(); }
await b.close(); for (const k in all) console.log(k.padEnd(66), list.map((v) => v + " " + all[k][v].sort((a, b) => a - b)[1].toFixed(3)).join("   "));
