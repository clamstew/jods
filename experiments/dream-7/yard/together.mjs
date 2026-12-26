// together.mjs <rounds> <1000|10000> <idea,idea,...>: all ideas, Preact, lit-html and jods in one run, so the machine is the same for all.
// The page has 1,000 rows as in bench/page, or 10,000 (then also a repeated select, and fewer repetitions).
import { existsSync, readFileSync, writeFileSync } from "node:fs"; import { dirname, join, resolve } from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const here = import.meta.dirname, main = join(here, "../main"), protos = join(here, "../protos");
const { versions } = await import(join(main, "bench/page/rows.mjs")); const { runPages } = await import(join(main, "bench/page/run.mjs"));
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const [rounds = "5", count = "1000", list = "objects"] = process.argv.slice(2);
for (const name of list.split(",")) {
  const p = join(protos, name), conf = JSON.parse(readFileSync(join(p, "yard.json"), "utf8")), entry = ["main.ts", "main.tsx", "main.js"].map((f) => join(p, "apps/rows", f)).find(existsSync), html = join(p, "apps/rows/index.html");
  const alias = Object.fromEntries(Object.entries(conf.alias || {}).map(([k, v]) => [k, resolve(p, v)])), plugins = conf.plugin ? [(await import(pathToFileURL(resolve(p, conf.plugin)))).default()] : [];
  const js = (await build({ entryPoints: [entry], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], alias, plugins, nodePaths: ["/tmp/jods-bench/node_modules"], legalComments: "none", ...(conf.jsx ? { jsx: "automatic", jsxImportSource: conf.jsx } : {}), loader: { ".html": "text" } })).outputFiles[0].text;
  versions[name] = (existsSync(html) ? `document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(readFileSync(html, "utf8").replace(/^[^]*<body[^>]*>|<\/body>[^]*$/g, ""))});\n` : "") + js;
}
versions["jods 5.0.5"] = versions.jods.replaceAll('"jods', '"jods-main');
async function big(count) {
  const app = window.app, make = (from, n) => Array.from({ length: n }, (_, i) => ({ id: from + i, label: "acorn " + (from + i) }));
  const table = () => document.querySelector("table, .table"), text = (i) => table().children[i].children[1].textContent;
  const task = () => new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = done; port2.postMessage(0); });
  // Only the script: placing 10,000 rows costs the browser the same with all, and would hide the difference.
  const time = async (change, right, what) => { await new Promise((d) => requestAnimationFrame(() => setTimeout(d))); const t = performance.now(); change(); await task(); while (!right() && performance.now() - t < 4000) await task(); const ms = performance.now() - t; void document.body.offsetHeight; if (!right()) throw new Error("wrong page after " + what); return ms; };
  const middle = (all) => all.sort((a, b) => a - b)[all.length >> 1], many = async (n, fn) => { const all = []; for (let i = 0; i < n + 2; i++) { const ms = await fn(i); if (i > 1) all.push(ms); } return middle(all); };
  const out = {};
  out.create = await many(2, async () => { app.set([]); await task(); await new Promise((d) => setTimeout(d, 60)); if (table().children.length) throw new Error("rows are still there"); return time(() => app.set(make(1, count)), () => table().children.length === count && text(count - 1) === "acorn " + count, "create"); });
  out.edit = await many(9, (i) => { const at = 5000 + i, old = text(at); return time(() => app.edit(at + 1), () => text(at) === old + "!", "edit"); });
  out.select = await many(9, (i) => time(() => app.select(3000 + i), () => table().children[2999 + i].className === "on", "select"));
  out.tenth = await many(5, () => { const old = text(9990); return time(() => app.tenth(), () => text(9990) === old + "!", "tenth"); });
  out.swap = await many(5, () => { const old = text(998); return time(() => app.swap(), () => text(1) === old, "swap"); });
  out.remove = await many(5, (i) => time(() => app.remove(4000 + i), () => table().children.length === count - 1 - i, "remove"));
  return out;
}
const names = [...list.split(","), "Preact", "lit-html", "jods 5.0.5"].filter((n) => versions[n]);
const { results, kilobytes, bytes } = await runPages(Number(rounds), names, count === "1000" ? undefined : big, count === "1000" ? undefined : Number(count));
const rows = Object.fromEntries(names.map((n) => [n, { ...Object.fromEntries(Object.entries(results[n]).map(([k, v]) => [k, v.ms])), kB: kilobytes[n].script, bytes: bytes[n] }]));
writeFileSync(join(here, `../reports/rows-${count}.json`), JSON.stringify({ date: new Date().toISOString(), rounds, rows }, null, 1)); console.table(rows);
