// How many of the mistakes does jods 5 tell in the console, in development, when somebody runs the app and uses all of it once?
import { createRequire } from "node:module"; import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { page } from "./dom.mjs"; import { root } from "./plugin/templates.mjs";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild"), work = mkdtempSync(join(import.meta.dirname, "tmp-run-")), wait = (n) => new Promise((r) => setTimeout(r, n));
const stub = `const seen = window.seen = []; for (const k of ["warn", "error"]) console[k] = (...a) => seen.push(a.map(String).join(" ").slice(0, 170)); window.addEventListener("error", (e) => seen.push("error: " + e.message)); window.addEventListener("unhandledrejection", (e) => seen.push("error: " + e.reason));
const fetch = window.fetch = async (u) => ({ ok: true, json: async () => /products/.test(u) ? [{ id: "p1", name: "tea", price: 300, stock: 2 }, { id: "p2", name: "mint", price: 200, stock: 9 }] : { number: 7 } });`;
async function run(dir) {
  const js = (await build({ entryPoints: [join(dir, "main.ts")], bundle: true, format: "iife", write: false, logLevel: "silent", conditions: ["development"], define: { "process.env.NODE_ENV": '"development"' }, nodePaths: [], alias: Object.fromEntries(["jods", "jods/element", "jods/html", "jods/history", "jods/batch", "jods/persist/local"].map((x) => [x, join(root, "dist", { jods: "index.dev.js", "jods/element": "element.dev.js", "jods/html": "html.js", "jods/history": "history.js", "jods/batch": "batch.js", "jods/persist/local": "persist-local.dev.js" }[x])])) })).outputFiles[0].text;
  const p = page(stub + js), ev = (el, n) => el.dispatchEvent(new p.window.Event(n, { bubbles: true, cancelable: true }));
  for (let i = 0; i < 3; i++) { await wait(20); for (const f of p.document.querySelectorAll("input, textarea")) if (f.type !== "checkbox") { f.value = "3"; ev(f, "input"); ev(f, "change"); ev(f, "blur"); } await wait(260); for (const f of p.document.querySelectorAll("form")) ev(f, "submit"); await wait(20); for (const b of p.document.querySelectorAll("button:not([data-testid=remove]):not([data-testid=line-remove]), [type=checkbox]")) b.click(); }
  await wait(50); const out = [...p.window.seen, ...p.errors.map((e) => "error: " + (e.detail?.message ?? e.message ?? e))]; p.close(); return [...new Set(out)];
}
for (const file of ["mistakes.mjs", "mistakes-3.mjs"]) {
  const { mistakes } = await import("./" + file), base = {}; let told = 0;
  for (const m of mistakes) {
    base[m.app] ??= await run(join(import.meta.dirname, "apps", m.app)); const d = join(work, file + m.n); cpSync(join(import.meta.dirname, "apps", m.app), d, { recursive: true });
    for (const [f, a, b] of m.edits) writeFileSync(join(d, f), readFileSync(join(d, f), "utf8").replace(a, () => b));
    const seen = (await run(d).catch((e) => ["does not build: " + e.message.split("\n")[1]])).filter((x) => !base[m.app].includes(x)); told += !!seen[0];
    console.log(String(m.n).padStart(2), m.name.padEnd(56), seen[0] ? "yes " + seen[0] : "-");
  }
  console.log(file, told, "of", mistakes.length, " unchanged apps say", Object.values(base).flat());
}
rmSync(work, { recursive: true, force: true }); process.exit();
