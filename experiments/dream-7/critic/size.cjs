// node size.cjs            bytes (gzip) of the packing app and of all three, piece by piece. The same esbuild options as yard.mjs
const { buildSync } = require("/tmp/jods-bench/node_modules/esbuild"), { gzipSync } = require("zlib"), fs = require("fs"), path = require("path");
const D = path.resolve(__dirname, "..");
const alias = (dir) => Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(dir + "/yard.json")).alias).map(([k, v]) => [k, path.resolve(dir, v)]));
exports.gz = (t) => gzipSync(t, { level: 9 }).length;
exports.app = (dir, app, define = {}, from = dir) => exports.gz(buildSync({ entryPoints: [["main.ts", "main.js"].map((f) => `${from}/apps/${app}/${f}`).find(fs.existsSync)], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"', ...define }, conditions: ["production"], alias: alias(dir), legalComments: "none", logLevel: "error" }).outputFiles[0].text);
exports.code = (dir, contents, define = {}) => exports.gz(buildSync({ stdin: { contents, resolveDir: dir }, bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"', ...define }, alias: alias(dir), legalComments: "none", logLevel: "error" }).outputFiles[0].text);
if (require.main === module) {
  const P = D + "/protos/objects", B = D + "/protos/base-jods";
  for (const a of ["counter", "packing", "orders", "timers"]) console.log(a.padEnd(8), "prototype", exports.app(P, a), " jods 5", exports.app(B, a), " the prototype's app with jods 5", exports.app(B, a, {}, P));
  const show = (n, c) => console.log(n.padEnd(34), exports.code(P, c), exports.code(B, c));
  show("html alone", `export { html } from "jods/html"`); show("store", `export { store } from "jods"`); show("store, computed", `export { store, computed } from "jods"`);
  show("store, element, html", `export * from "jods/element"; export { store } from "jods"; export { html } from "jods/html"`);
  show("+ history", `export * from "jods/element"; export { store } from "jods"; export { html } from "jods/html"; export { history } from "jods/history"`);
  show("+ persist", `export * from "jods/element"; export { store } from "jods"; export { html } from "jods/html"; export { history } from "jods/history"; export { persist } from "jods/persist/local"`);
}
