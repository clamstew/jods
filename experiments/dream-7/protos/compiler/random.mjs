// Random apps, each run with the Proxy and compiled, with the same random clicks, letters and changes. After each step both pages must be the same.
//   JS=1: the same as JavaScript, without types. random.mjs [apps] [first seed] [json options of the plugin]
import { createRequire } from "node:module"; import { mkdirSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path";
import jods from "./plugin/index.mjs"; import { page } from "./dom.mjs";
const { build, transformSync } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const [count = 50, first = 1, more = "{}"] = process.argv.slice(2), silent = process.env.SILENT !== "0", dir = join(import.meta.dirname, "tmp-random-" + process.pid); mkdirSync(dir);
const rng = (seed) => () => ((seed = (seed + 0x6d2b79f5) | 0), (((t) => ((t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)), (t ^ (t >>> 14)) >>> 0))(Math.imul(seed ^ (seed >>> 15), 1 | seed))) / 4294967296);
function source(r) {
  const pick = (...a) => a[Math.floor(r() * a.length)], some = (p) => r() < p, n = (k) => Math.floor(r() * k);
  const text = (i) => pick(`s.a`, `s.b`, `t.o.x`, `t.o.y.z`, `s.flag ? "yes" : "no"`, `done()`, `sum()`, `s.list.length`, `names()`, `t.words.join("-")`, `s.sel`, `label(s.a)`, ...(i ? [`${i}.name`, `${i}.n`, `${i}.tags.length`, `${i}.done && "done"`, `${i}.id === s.sel ? "*" : ""`, `${i}.o.deep`, `${i}.tags.join()`] : []));
  const num = () => pick("1", "s.a + 1", "3", "Math.max(0, s.a - 2)"), str = () => pick('"q"', '"wert"', "s.b + \"!\"", 'String(s.a)', '""');
  const change = (i) => pick(`s.a++`, `s.a = ${num()}`, `s.b = ${str()}`, `s.flag = !s.flag`, `t.o.x += 2`, `t.o.y.z = ${num()}`, `t.o = { x: ${num()}, y: { z: 1 } }`, `s.list.push(row(${str()}))`, `s.list.splice(${n(3)}, 1)`, `s.list.reverse()`, `s.list = s.list.filter((x) => x.n % 3 !== ${n(3)})`, `s.list.sort((x, y) => x.n - y.n)`, `t.words.push(${str()})`, `t.words.length = ${n(2)}`, `Object.assign(s, { a: ${num()}, b: ${str()} })`, `s.sel = s.list[${n(3)}]?.id ?? null`, `up(s.list[${n(3)}])`, `s.list.forEach((x) => { x.done = !x.done; })`, `for (const x of s.list) x.n += 1`, `{ const [x] = s.list; if (x) x.tags.push(${str()}); }`, `{ const { list } = s; if (list[1]) [list[0], list[1]] = [list[1], list[0]]; }`, `delete t.map[${str()}]`, `t.map[${str()}] = ${num()}`, `s.b = s.b`, `{ const copy = [...s.list]; copy.pop(); s.list = copy; }`, `{ const x = s.list.find((x) => x.n > 1); if (x) { x.o.deep++; x.name = x.name + "."; } }`, `{ const all = []; for (const x of s.list) all.push(x.name); t.words = all; }`, `s.list.unshift(...s.list.splice(1, 1))`, ...(i ? [`${i}.name += "x"`, `${i}.n--`, `${i}.done = !${i}.done`, `up(${i})`, `s.sel = ${i}.id`, `s.list = s.list.filter((x) => x.id !== ${i}.id)`, `${i}.tags.push("t")`, `${i}.o = { deep: ${num()} }`] : []));
  const handler = (i) => pick(`() => ${wrap(change(i))}`, `() => { ${change(i)}; ${change(i)}; }`, `async () => { ${change(i)}; await 0; ${change(i)}; }`);
  const wrap = (c) => (/^\{|^for/.test(c) ? `{ ${c} }` : /^Object|^s\.list\.(push|splice|rev|sort|for|un)|^up|\+\+$|--$/.test(c) ? c : `{ ${c}; }`);
  const field = (i) => pick(`<input class="f" .value=\${s.b} @input=\${(e: any) => (s.b = e.target.value)}>`, `<input class="f" .value=\${s.b} @change=\${(e: any) => (s.b = e.target.value)}>`, `<input class="f" type="checkbox" .checked=\${s.flag} @change=\${() => (s.flag = !s.flag)}>`, `<input class="f" .value=\${s.a} @input=\${(e: any) => (s.a = Number(e.target.value) || 0)}>`, `<input class="f" value=\${s.b}>`, `<input class="f" type="checkbox" ?checked=\${s.flag}>`, `<textarea class="f" .value=\${t.o.x} @input=\${(e: any) => { t.o.x = e.target.value.length; }}></textarea>`, `<select class="f" .value=\${String(s.a % 3)} @change=\${() => { s.flag = !s.flag; }}><option>0</option><option>1</option><option>2</option></select>`, ...(i ? [`<input class="f" .value=\${${i}.name} @input=\${(e: any) => (${i}.name = e.target.value)}>`, `<input class="f" .value=\${${i}.name} @change=\${(e: any) => (${i}.name = e.target.value)}>`, `<input class="f" type="checkbox" .checked=\${${i}.done} @change=\${() => (${i}.done = !${i}.done)}>`, `<input class="f" type="checkbox" .checked=\${s.sel === ${i}.id} @change=\${() => (s.sel = ${i}.id)}>`] : []));
  const node = (i, d) => pick(() => `<b>\${${text(i)}}</b>`, () => `<p>a \${${text(i)}} b \${${text(i)}}</p>`, () => `<i class=\${${text(i)}}>x</i>`, () => `<i title="v \${${text(i)}} w \${${text(i)}}">y</i>`, () => `<button class="k" @click=\${${handler(i)}}>k</button>`, () => `<button class="k" ?disabled=\${${pick("s.flag", "!s.b", "s.a > 3")}} @click=\${${handler(i)}}>d</button>`, () => field(i), () => `\${${pick("s.flag", "s.a > 2", "s.b", ...(i ? [i + ".done"] : []))} ? html\`${nodes(i, d + 1)}\` : ${pick("null", '"none"', `html\`${nodes(i, d + 1)}\``)}}`, ...(d < 2 && !i ? [() => list(d), () => list(d)] : []), ...(i ? [() => `<one-row .item=\${${i}} .n=\${${i}.n}></one-row>`, () => `<ul>\${${i}.tags.map((g) => html\`<li>\${g}</li>\`)}</ul>`] : [() => `<two-box .rows=\${s.list} label=\${s.b}></two-box>`]))();
  const nodes = (i, d) => Array.from({ length: 1 + n(d ? 2 : 4) }, () => node(i, d)).join(pick("", " ", "\n   "));
  const flat = (i, d) => nodes(i, d).replace(/<one-row[^>]*><\/one-row>/g, "<hr>"); // not inside of itself
  const list = (d) => `<div>\${s.list${pick("", ".filter((x) => !x.done)", ".slice().reverse()")}.map((x) => html\`<section ${some(0.75) ? "key=${x.id} " : ""}>${nodes("x", d + 1)}</section>\`)}</div>`;
  return `import { computed, store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html";
type Row = { id: string; name: string; n: number; done: boolean; tags: string[]; o: { deep: number } };
let ids = 0;
function row(name: string): Row { ids++; return { id: "i" + ids, name, n: ids, done: false, tags: [], o: { deep: 0 } }; }
const s = store({ a: 1, b: "text", flag: false, sel: null as string | null, list: [] as Row[] });
const t = store({ o: { x: 1, y: { z: 2 } }, words: ["w"], map: {} as Record<string, number> });
const done = computed(() => s.list.filter((x) => x.done).length);
const sum = computed(() => { let all = 0; for (const x of s.list) all += x.n; return all; });
const names = computed(() => { const all: string[] = []; for (const x of s.list) all.push(x.name); return all.sort().join(); });
const label = (a: number) => "l" + a + t.o.x;
function up(x: Row | undefined) { if (!x) return; x.n++; x.o.deep += 1; }
class OneRow extends JodsElement { static props = { item: null as Row | null, n: 0 }; own = store({ open: false, draft: null as string | null });
  render({ item: x }: typeof OneRow.props) { if (!x) return null; const { own } = this;
    return html\`<button class="k" @click=\${() => (own.open = !own.open)}>\${own.open ? "-" : "+"}</button><input class="f" .value=\${own.draft ?? x.name} @input=\${(e: any) => (own.draft = e.target.value)} @blur=\${() => { if (own.draft != null) x.name = own.draft; own.draft = null; }}>\${own.open && html\`${flat("x", 1)}\`}${flat("x", 2)}\`; } }
OneRow.define("one-row");
class TwoBox extends JodsElement { static props = { rows: [] as Row[], label: "" };
  render({ rows, label: title }: typeof TwoBox.props) { return html\`<em>\${title}:\${rows.length}</em>${nodes("", 1).replace(/<two-box[^>]*><\/two-box>/g, "<hr>")}\`; } }
TwoBox.define("two-box");
class MyApp extends JodsElement { render() { return html\`${nodes("", 0)}${list(0)}\`; } }
MyApp.define("my-app");
for (const x of ["one", "two", "three"]) s.list.push(row(x));
document.querySelector("#app")!.append(document.createElement("my-app"));
(window as any).act = [${Array.from({ length: 10 }, () => `() => ${wrap(change())}`).join(", ")}];
`;
}
const show = (p) => p.document.querySelector("#app").innerHTML + "\n" + [...p.document.querySelectorAll(".f")].map((f) => (f.type === "checkbox" ? f.checked : f.value)).join("|") + " focus:" + [...p.document.querySelectorAll("*")].indexOf(p.document.activeElement);
let bad = 0, kept = 0, steps = 0, plain = 0;
const kinds = {};
for (let i = 0; i < +count; i++) {
  const seed = +first + i, isJs = !!process.env.JS, typed = source(rng(seed)), code = isJs ? transformSync(typed, { loader: "ts", target: "es2022" }).code : typed, file = join(dir, `app${seed}.${isJs ? "js" : "ts"}`); writeFileSync(file, code); if (process.env.SHOW) { console.log(code); process.exit(); }
  let info;
  const make = async (o, seen) => (await build({ entryPoints: [file], bundle: true, format: "esm", write: false, logLevel: "silent", define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], plugins: [jods({ ...o, seen })] })).outputFiles[0].text;
  let pages;
  try { pages = [page(await make({ templates: false, state: false })), page(await make({ whitespace: "keep", ...JSON.parse(more) }, (r) => (info = r)))]; }
  catch (e) { console.log(seed, "BUILD", e.message.slice(0, 500)); bad++; continue; }
  if (info?.plain) plain++; else for (const x of info?.notes || []) kinds[x.text] = (kinds[x.text] || 0) + 1;
  const r = rng(seed * 7919), ago = [];
  const wait = () => new Promise((d) => setTimeout(d));
  await wait();
  for (let k = 0; k < 60; k++) {
    const how = r(), at = r(), z = r(), letters = ["a", "7", "", "zz"][Math.floor(r() * 4)];
    let what = "";
    for (const p of pages) {
      const buttons = [...p.document.querySelectorAll(".k")], fields = [...p.document.querySelectorAll(".f")], { Event } = p.window;
      try {
        if (how < 0.35) { const b = buttons[Math.floor(at * buttons.length)]; what = "click " + Math.floor(at * buttons.length); if (b) { b.focus(); b.click(); } }
        else if (how < 0.75) {
          const f = fields[Math.floor(at * fields.length)]; if (!f) continue;
          what = "field " + Math.floor(at * fields.length) + " " + letters; f.focus();
          if (f.type === "checkbox") f.click();
          else if (f.localName === "select") { f.selectedIndex = Math.floor(z * 3); f.dispatchEvent(new Event("change", { bubbles: true })); }
          else { f.value += letters; const tell = !silent || z < 0.7; what += tell ? " input" : ""; if (tell) f.dispatchEvent(new Event("input", { bubbles: true })); if (z < 0.3) f.dispatchEvent(new Event("change", { bubbles: true })); }
          f.mine = f.type === "checkbox" ? f.checked : f.value; // what the person sees right after it
        } else { const a = Math.floor(at * 10); what = "act " + a; p.window.act[a](); if (z < 0.3) p.window.act[(a + 3) % 10](); }
      } catch (e) { p.errors.push(e); }
    }
    ago.push(what); steps++;
    await wait();
    const [x, y] = pages.map(show);
    if (x !== y || !pages[0].errors.length !== !pages[1].errors.length) {
      // Only letters that nobody stored, and the compiled page still has them?
      const [xf, yf] = [x, y].map((t) => t.split("\n").at(-1).split(/[|]| focus:/)), html = [x, y].map((t) => t.slice(0, t.lastIndexOf("\n")));
      // All that differs is in fields where someone typed or chose something that the app has not stored
      const mine = [...pages[1].document.querySelectorAll(".f")].map((f) => f.mine);
      if (x !== y && html[0] === html[1] && xf.length === yf.length && xf.every((v, i) => v === yf[i] || String(mine[i]) === yf[i])) { kept++; if (process.env.WHY) console.log("kept", seed, k, xf.filter((v, i) => v !== yf[i]), yf.filter((v, i) => v !== xf[i]), ago.slice(-2)); break; }
      bad++;
      let d = 0; while (d < x.length && x[d] === y[d]) d++;
      console.log(`seed ${seed} step ${k}: ${ago.slice(-3).join(", ")}\n  proxy    ...${JSON.stringify(x.slice(Math.max(0, d - 80), d + 80))}\n  compiled ...${JSON.stringify(y.slice(Math.max(0, d - 80), d + 80))}`, pages.map((p) => p.errors.slice(-1).map((e) => String(e?.detail?.stack || e?.stack || e).slice(0, 300))));
      break;
    }
  }
  pages.forEach((p) => p.close());
}
console.log({ apps: +count, plain, steps, different: bad, "input that the app has not stored: only the compiled page kept it": kept, kinds });
rmSync(dir, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
