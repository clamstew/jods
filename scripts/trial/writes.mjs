// node scripts/trial/writes.mjs [folder with src/ ...]: what a write costs in µs, until everybody heard of it. So a version that tells later has no advantage.
// "each": every write is its own turn (a click, a message). "loop": all writes in one turn. "loop in batch()": the same in a batch.
import { createRequire } from "node:module"; import { tmpdir } from "node:os"; import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const me = fileURLToPath(import.meta.url), file = (i) => join(tmpdir(), `jods-writes-${i}.mjs`);
if (process.argv[2] === "run") {
  const { store: st, computed, onUpdate, json, history, ask, batch } = await import(process.argv[3]), out = {}; let last; const store = (x) => (last = st(x));
  const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: i, done: false, text: "t" + i }));
  const time = (name, n, make) => { for (const mode of ["each", "loop", "loop in batch()"]) { const all = []; for (let r = 0; r < 9; r++) { const w = make(); w.s ||= last; const t = performance.now(); if (mode === "each") for (let i = 0; i < n; i++) w(i), ask(); else if (mode === "loop") { for (let i = 0; i < n; i++) w(i); ask(); } else { batch(w.s, () => { for (let i = 0; i < n; i++) w(i); }); ask(); } all.push(performance.now() - t); } out[name + ", " + mode] = +(Math.min(...all.slice(2)) * 1e3 / n).toPrecision(3); } };
  time("nobody listens", 2e4, () => { const s = store({ n: 0 }); return () => s.n++; });
  time("one listens to the key", 2e4, () => { const s = store({ n: 0 }); let x = 0; onUpdate(s, () => { x += s.n; }); return () => s.n++; });
  time("1,000 listen to the key", 200, () => { const s = store({ n: 0 }); let x = 0; for (let k = 0; k < 1000; k++) onUpdate(s, () => { x += s.n; }); return () => s.n++; });
  time("1,000 listen to a row each", 1000, () => { const s = store({ rows: rows(1000) }); let x = 0; for (let k = 0; k < 1000; k++) onUpdate(s, () => { x += s.rows[k].done; }); return (i) => (s.rows[i].done = !s.rows[i].done); });
  time("one listens to 1,000 rows", 1000, () => { const s = store({ rows: rows(1000) }); let x = 0; onUpdate(s, () => { for (const r of s.rows) x += r.done; }); return (i) => (s.rows[i].done = !s.rows[i].done); });
  time("a key beside, one listens to 1,000 rows", 1000, () => { const s = store({ rows: rows(1000), n: 0 }); let x = 0; onUpdate(s, () => { for (const r of s.rows) x += r.done; }); return () => s.n++; });
  time("computed over 1,000 rows, one listens to it", 1000, () => { const s = store({ rows: rows(1000), open: computed(() => s.rows.filter((r) => !r.done).length) }); let x = 0; onUpdate(s, () => { x += s.open; }); return (i) => (s.rows[i].done = !s.rows[i].done); });
  time("computed over 1,000 rows, read after each write", 1000, () => { const s = store({ rows: rows(1000), open: computed(() => s.rows.filter((r) => !r.done).length) }); let x = 0; return (i) => { s.rows[i].done = !s.rows[i].done; x += s.open; }; });
  time("json() in a subscriber, 1,000 rows", 1000, () => { const s = store({ rows: rows(1000) }); let x = 0; onUpdate(s, () => { x += json(s).rows.length; }); return (i) => (s.rows[i].done = !s.rows[i].done); });
  time("undo, 1,000 rows", 1000, () => { const s = store({ rows: rows(1000) }); history(s); return (i) => (s.rows[i].done = !s.rows[i].done); });
  time("push, one listens to the length", 2000, () => { const s = store({ rows: [] }); let x = 0; onUpdate(s, () => { x += s.rows.length; }); return (i) => s.rows.push({ i }); });
  console.log(JSON.stringify(out));
} else {
  const { build } = createRequire(createRequire(import.meta.url).resolve("vite"))("esbuild"); // the one that vite brings
  const names = process.argv[2] ? process.argv.slice(2) : ["."], all = {};
  for (const [i, n] of names.entries()) { const dir = resolve(n), clock = /export const flush\b/.test((await import("node:fs")).readFileSync(dir + "/src/core/store/engine.ts", "utf8"));
    await build({ stdin: { contents: `export { store, computed, onUpdate, json } from "./src/index"; export { history } from "./src/history/index"; export { batch } from "./src/batch/index"; ${clock ? 'export { flush as ask } from "./src/core/store/engine";' : "export const ask = () => {};"}`, resolveDir: dir, loader: "ts" }, bundle: true, format: "esm", target: "es2022", define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" }, conditions: ["production"], outfile: file(i), logLevel: "error" }); console.log(n, clock ? "one clock" : "tells in the write"); }
  for (let r = 0; r < +(process.env.R || 5); r++) for (const [i, n] of names.entries()) { const p = spawnSync(process.execPath, [me, "run", file(i)], { encoding: "utf8" }); if (p.status) { console.log(n, p.stderr.slice(0, 600)); process.exit(1); } for (const [k, v] of Object.entries(JSON.parse(p.stdout))) ((all[k] ??= {})[n] ??= []).push(v); }
  console.log("µs a write"); for (const [k, v] of Object.entries(all)) console.log(k.padEnd(56), names.map((n) => String(Math.min(...v[n])).padStart(8)).join(" "));
}
