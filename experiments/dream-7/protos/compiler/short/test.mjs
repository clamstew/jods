import { createRequire } from "node:module"; import { page } from "../dom.mjs"; import { gzipSync } from "node:zlib"; import { join } from "node:path"; import { readFileSync, readdirSync } from "node:fs"; import { root } from "../plugin/templates.mjs";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const js = (await build({ entryPoints: [join(import.meta.dirname, "app.ts")], bundle: true, minify: true, format: "esm", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], logLevel: "error", alias: Object.fromEntries(["element", "html"].map((x) => ["jods/" + x, join(root, `src/${x}/index.ts`)])) })).outputFiles[0].text;
const p = page(js), q = (s) => p.document.querySelector(s), ev = (el, n) => el.dispatchEvent(new p.window.Event(n, { bubbles: true })), tick = (n = 5) => new Promise((r) => setTimeout(r, n)); await tick();
q("button").click(); q("button").click(); await tick(); console.log("2 =", q("button").textContent);
q("input").value = "ada"; ev(q("input"), "input"); const box = q("input[type=checkbox]"); box.checked = true; ev(box, "change"); await tick(); console.log("ADA 0 =", q("p").textContent);
q("a").click(); await tick(); console.log("after await, 5 =", q("p").textContent); q("b").click(); await tick(20); console.log("in a timer without draw(), 9 =", q("p").textContent, " <- stays old"); console.log(p.errors, gzipSync(js).length, "B");
// What it would save in the apps, by text
const tokens = (t) => t.replace(/\/\*[^]*?\*\/|^\s*\/\/.*$/gm, "").match(/\w+|[^\w\s]/g).length; let sum = [0, 0, 0], pairs = 0, views = 0;
for (const app of ["packing", "orders", "timers"]) { const d = join(import.meta.dirname, "../apps", app); for (const f of readdirSync(d).filter((f) => /\.ts$/.test(f))) { const a = readFileSync(join(d, f), "utf8");
  const b = a.replace(/\.(value|checked)=\$\{([\w.]+)\.(\w+)\}\s*@(input|change)=\$\{\((?:event: Event)?\) => \((?:\2\.\3 = value\(event\)|\2\.\3 = !\2\.\3)\)\}/g, (_, n, o, k) => (pairs++, `::${n}=\${[${o}, "${k}"]}`));
  const c = b.replace(/class (\w+) extends JodsElement \{\s*render\(\) \{\s*return (html`[^]*?`);\s*\}\s*\}\s*\1\.define\((".*?")\);/g, (_, n, v, t) => (views++, `component(${t}, () => ${v});`)); sum[0] += tokens(a); sum[1] += tokens(b); sum[2] += tokens(c); } }
console.log("tokens of the three apps: now", sum[0], " with ::value", sum[1], `(${pairs} fields)`, " and with component(tag, view)", sum[2], `(${views} components)`);
process.exit();
