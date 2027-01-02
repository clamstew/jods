// node scripts/trial/weigh.mjs [folder with src/] [--mangle] [--target=es2022] [--json]: bundles straight from src as size-limit would, prints gzip bytes of the usual combinations
import { createRequire } from "node:module"; const { build } = createRequire(createRequire(import.meta.url).resolve("vite"))("esbuild"); // the one that vite brings
import { gzipSync, brotliCompressSync, constants } from "node:zlib"; import { writeFileSync } from "node:fs"; import { resolve } from "node:path";
export const gz = (t) => gzipSync(t, { level: 9 }).length;
export const CASES = (d) => ({
  store: `export { store } from "${d}/src/index";`,
  main: `export * from "${d}/src/index";`,
  element: `export * from "${d}/src/element/index";`,
  html: `export * from "${d}/src/html/index";`,
  page: `export { store } from "${d}/src/index"; export { JodsElement } from "${d}/src/element/index"; export { html } from "${d}/src/html/index";`,
  live: `export { store } from "${d}/src/index"; export { JodsElement } from "${d}/src/element/index"; export { html } from "${d}/src/html/index"; export { persist, sync } from "${d}/src/live/index";`,
  undo: `export { store } from "${d}/src/index"; export { history } from "${d}/src/history/index";`,
});
export const bundle = async (d, code, extra = {}) => (await build({ stdin: { contents: code, resolveDir: d }, bundle: true, minify: true, write: false, format: "esm", target: "es2020", define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" }, conditions: ["production"], logLevel: "error", ...extra })).outputFiles[0].text;
export const weigh = async (d, extra = {}, only) => { const out = {}; await Promise.all(Object.entries(CASES(resolve(d))).filter(([k]) => !only || only.includes(k)).map(async ([k, c]) => { try { const t = await bundle(d, c, extra); out[k] = [gz(t), t.length]; } catch (e) { out[k] = ["ERR " + e.message.split("\n")[1], 0]; } })); return out; };
if (process.argv[1].endsWith("weigh.mjs")) {
  const [d = ".", ...f] = process.argv.slice(2), extra = {};
  if (f.includes("--mangle")) { extra.mangleProps = /^_/; extra.reserveProps = /^(_queued|__proto__)$/; }
  const t = f.find((x) => x.startsWith("--target=")); if (t) extra.target = t.slice(9);
  const r = await weigh(d, extra); console.log(Object.keys(CASES("x")).map((k) => `${k} ${r[k][0]} (${r[k][1]})`).join("  "));
}
