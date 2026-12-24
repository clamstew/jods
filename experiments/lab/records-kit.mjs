// Shared by the `v/rec-*` experiments: seeded random programs, gzip size, and jods built for Node.
import { gzipSync } from "node:zlib"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module"; import { mkdtempSync, rmSync } from "node:fs";
export const here = dirname(fileURLToPath(import.meta.url));
const { build } = createRequire((process.env.LAB_MODULES || "/tmp/jods-bench") + "/package.json")("esbuild");
const src = join(here, "../../src");
const jods = { name: "jods", setup(b) { b.onResolve({ filter: /^jods(\/.*)?$/ }, (a) => ({ path: join(src, a.path === "jods" ? "index.ts" : a.path.slice(5) + "/index.ts") })); } };
const opts = { bundle: true, format: "esm", target: "es2022", logLevel: "error", define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" }, plugins: [jods] };
/** Gzip bytes of `code` with everything it imports. */
export const size = async (code, dir = here) => gzipSync((await build({ ...opts, stdin: { contents: code, resolveDir: dir }, minify: true, mangleProps: /^_/, write: false })).outputFiles[0].contents, { level: 9 }).length;
/** Import code that uses jods, in Node. */
export const load = async (code) => { const dir = mkdtempSync(join(here, ".tmp-")), f = join(dir, "x.mjs"); try { await build({ ...opts, stdin: { contents: code, resolveDir: here }, outfile: f }); return await import(f); } finally { rmSync(dir, { recursive: true }); } };
export const loadJods = () => load(`export * from "jods"; export * from "jods/history"; export * from "jods/persist"; export * from "jods/sync"; export { batch } from "jods/batch";`);
export const rng = (seed) => { seed = (seed * 7919 + 1) >>> 0; return (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; }; };
export const row = (id, r = () => 0) => ({ id, label: "nut " + r(50), n: r(100), done: !r(3), tags: Array.from({ length: r(3) }, () => "t" + r(9)), subs: [] });
export const first = (r, next, n = r(7)) => ({ title: "T", meta: {}, rows: Array.from({ length: n }, () => row(next(), r)) });
/** One random write, plain mutations. `next()` makes an id. Returns its name. */
export const mutate = (s, r, next) => {
  const rows = s.rows, i = r(rows.length || 1), x = rows[i], j = r(rows.length || 1), ops = {
    title() { s.title = "T" + r(99); }, meta() { s.meta.a = r(9); }, metaDel() { delete s.meta.a; }, metaDeep() { s.meta.b = { c: r(9), d: [r(3)] }; }, metaDeep2() { if (s.meta.b) s.meta.b.c = r(9); },
    push() { rows.push(row(next(), r)); }, unshift() { rows.unshift(row(next(), r)); }, splice() { rows.splice(i, r(3), row(next(), r)); }, all() { if (!r(4)) s.rows = [row(next(), r), row(next(), r)]; },
    ...(x && { label() { x.label = "x" + r(999); }, done() { x.done = !x.done; }, n() { x.n = r(100); }, remove() { rows.splice(i, 1); }, swap() { const a = rows[i]; rows[i] = rows[j]; rows[j] = a; },
      reverse() { rows.reverse(); }, sort() { rows.sort((a, b) => a.n - b.n || (a.id < b.id ? -1 : 1)); }, tag() { x.tags.push("p" + r(9)); }, tagEdit() { if (x.tags.length) x.tags[0] = "e" + r(9); },
      note() { x.note = "n" + r(9); }, noteDel() { delete x.note; }, sub() { x.subs.unshift({ id: next(), t: r(9) }); }, subEdit() { if (x.subs.length) x.subs[0].t = r(99); }, subRev() { x.subs.reverse(); }, filter() { s.rows = rows.filter((q) => !q.done); }, map() { s.rows = rows.map((q) => (q.id === x.id ? { ...q, done: !q.done } : q)); } }),
  }, k = Object.keys(ops), name = k[r(k.length)]; ops[name](); return name;
};
export const copy = (v) => JSON.parse(JSON.stringify(v));
/** Equal as data: key order does not count, list order does. */
export const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
export const must = (ok, ...say) => { if (!ok) { console.log("WRONG", ...say); process.exit(1); } };
export const ms = (fn, n = 5) => { const t = []; for (let i = 0; i < n; i++) { const s = performance.now(); fn(); t.push(performance.now() - s); } return t.sort((a, b) => a - b)[n >> 1].toFixed(2); };
