// Apps with many templates, made by script: 60% components with a list and two or three small templates each. Same source, all ways to build it.
import { createRequire } from "node:module"; import { gzipSync } from "node:zlib"; import { mkdtempSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path";
import jods from "./plugin/index.mjs";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(r() * a.length)];
const things = "invoice customer order product ticket message project account booking payment shipment report team member device sensor recipe lesson student course vehicle route event speaker task note article comment review coupon warehouse supplier contract employee patient visit room".split(" ");
const fields = "name title status amount email phone city street country price quantity total owner created updated due priority category color size weight width height rating score level code number reference comment summary description label link path version author language currency".split(" ");
const verbs = "save remove archive open close approve reject send copy move assign rename restore publish print export start stop pause".split(" ");
const Cap = (s) => s[0].toUpperCase() + s.slice(1);
function component(n) {
  const thing = pick(things), id = Cap(thing) + n, f = [...new Set(Array.from({ length: 5 }, () => pick(fields)))], v = [...new Set(Array.from({ length: 3 }, () => pick(verbs)))], tag = `${thing}-${n}`, s = `${thing}${n}`;
  const title = pick(["Overview", "Details", "All", "Recent", "Open", "My"]) + " " + thing + "s";
  let count = 0; const t = (text) => (count++, "html`" + text + "`");
  const cell = (x) => pick([`<span class="${x}">\${row.${x}}</span>`, `<p>${Cap(x)}: <b>\${row.${x}}</b></p>`, `<td class="${x}">\${row.${x}}</td>`, `<div class="cell \${row.${x} ? "full" : "empty"}">\${row.${x}}</div>`]);
  const extra = [() => `\${${s}.error && ${t(`<p class="error" role="alert">\${${s}.error}</p>`)}}`, () => `\${${s}.busy ? ${t(`<p class="busy">Loading ${thing}s…</p>`)} : ${t(`<button type="button" @click=\${() => load${id}()}>Load ${thing}s again</button>`)}}`, () => `\${${s}.rows.length === 0 && ${t(`<div class="empty"><h3>No ${thing}s yet</h3><p>Make the first one.</p></div>`)}}`, () => ""];
  const row = t(`<li key=\${row.id} class=\${row.id === ${s}.selected ? "on" : ""}>\n            ${f.slice(0, 4).map(cell).join("\n            ")}\n            <button type="button" title="${Cap(v[0])}" @click=\${() => ${v[0]}${id}(row)}>${Cap(v[0])}</button>\n          </li>`);
  const text = `import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
type Row = { id: string; ${f.map((x) => `${x}: string`).join("; ")} };
export const ${s} = store({ rows: [] as Row[], selected: "", filter: "", busy: false, error: "" });
const shown = computed(() => ${s}.rows.filter((row) => row.${f[0]}.includes(${s}.filter)));
function ${v[0]}${id}(row: Row) {
  ${s}.selected = row.id;
  row.${f[1] ?? f[0]} = "${v[0]}";
}
async function load${id}() {
  ${s}.busy = true;
  const response = await fetch("/api/${thing}s");
  if (response.ok) ${s}.rows = await response.json();
  else ${s}.error = "The ${thing}s could not be loaded.";
  ${s}.busy = false;
}
class ${id} extends JodsElement {
  render() {
    return ${t(`
      <section class="${thing}">
        <h2>${title}</h2>
        <input type="search" aria-label="Search ${thing}s" .value=\${${s}.filter} @input=\${(event: any) => (${s}.filter = event.target.value)} />
        ${pick(extra)()}
        ${pick(extra)()}
        <ul>
          \${shown().map((row) => ${row})}
        </ul>
        <button type="button" ?disabled=\${!${s}.selected} @click=\${() => (${s}.rows = ${s}.rows.filter((row) => row.id !== ${s}.selected))}>${Cap(v[1] ?? "remove")} the ${thing}</button>
      </section>`)};
  }
}
${id}.define("${tag}");
`;
  return { text, tag, count };
}
const dir = mkdtempSync(join(import.meta.dirname, "tmp-scale-")), gz = (t) => gzipSync(t, { level: 9 }).length, all = [];
let n = 0, made = 0;
const ways = { none: { templates: false, state: false }, templates: { state: false }, code: { templates: "code", state: false }, state: {}, "code-state": { templates: "code" } };
console.log("templates".padEnd(12) + Object.keys(ways).map((w) => w.padStart(12)).join("") + "   gzip, B");
const rows = [];
for (const goal of [10, 30, 100, 300, 600]) {
  while (made < goal) { const c = component(n++); all.push(c); made += c.count; writeFileSync(join(dir, `c${n}.ts`), c.text); }
  const main = join(dir, "main.ts"); writeFileSync(main, all.map((_, i) => `import "./c${i + 1}";`).join("\n") + `\ndocument.body.innerHTML = "${all.map((c) => `<${c.tag}></${c.tag}>`).join("")}";\n`);
  const sizes = {};
  for (const [w, o] of Object.entries(ways)) sizes[w] = gz((await build({ entryPoints: [main], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], plugins: [jods({ verbose: goal === 10, ...o })], legalComments: "none" })).outputFiles[0].text);
  rows.push([made, sizes]);
  console.log(String(made).padEnd(12) + Object.values(sizes).map((x) => String(x).padStart(12)).join("") + `   (${n} components)`);
}
const [a, b] = [rows[1], rows.at(-1)];
console.log("per template".padEnd(12) + Object.keys(ways).map((w) => ((b[1][w] - a[1][w]) / (b[0] - a[0])).toFixed(1).padStart(12)).join(""));
rmSync(dir, { recursive: true, force: true });
