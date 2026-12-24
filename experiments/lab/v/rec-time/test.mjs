import { execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
import { canon, copy, first, load, ms, must, mutate, rng, row, size } from "../../records-kit.mjs"; import { produce, timeline } from "./time.js"; import * as C from "./chunks.js"; import { diff } from "../rec-diff/diff.js"; import { patch } from "../rec-server/patch.js";
const kind = process.argv[2], N = 10000, STEPS = +process.argv[3] || 1000;
if (kind) {
  const rows = () => Array.from({ length: N }, (_, i) => row(i)), heap = () => { gc(); gc(); return process.memoryUsage().heapUsed; }; let keep, s = { rows: rows() }, took; const before = heap(), t = performance.now();
  if (kind === "array") { keep = [s]; for (let i = 0; i < STEPS; i++) { const j = (i * 7) % N; s = { ...s, rows: s.rows.with(j, { ...s.rows[j], n: i }) }; keep.push(s); } }
  if (kind === "draft") { keep = timeline(s); for (let i = 0; i < STEPS; i++) keep.change((d) => { d.rows[(i * 7) % N].n = i; }); }
  if (kind === "blocks") { let l = C.list(s.rows); keep = [l]; for (let i = 0; i < STEPS; i++) { const j = (i * 7) % N; l = C.set(l, j, { ...C.get(l, j), n: i }); keep.push(l); } }
  if (kind === "records") { keep = [s]; for (let i = 0; i < STEPS; i++) { const j = (i * 7) % N, n = { ...s, rows: s.rows.with(j, { ...s.rows[j], n: i }) }, d = diff(s, n); s = n; keep.push(d); } keep[0] = s; }
  if (kind === "copies") { keep = [s]; for (let i = 0; i < STEPS; i++) { const n = copy(s); n.rows[(i * 7) % N].n = i; keep.push((s = n)); } }
  if (kind === "jods") { const { store, history } = await load(`export { store } from "jods"; export { history } from "jods/history"`), st = store(s), h = history(st, { maxEntries: 1e9 }), b = heap(), t0 = performance.now(); for (let i = 0; i < STEPS; i++) st.rows[(i * 7) % N].n = i + 1; took = performance.now() - t0; keep = [h, st]; console.log(((heap() - b) / 1e6).toFixed(1).padStart(8), "MB", (took / STEPS).toFixed(3), "ms per step"); process.exit(0); }
  took = performance.now() - t; console.log(((heap() - before) / 1e6).toFixed(1).padStart(8), "MB", (took / STEPS).toFixed(3), "ms per step"); void keep; if (keep.length < 0) console.log(s); process.exit(0);
}
for (let seed = 1; seed <= 1500; seed++) {
  const r = rng(seed); let id = 0; const next = () => ++id, a = first(r, next), was = canon(a), t = timeline(a), log = [was], plain = copy(a), freeze = (o) => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } }; freeze(a);
  for (let i = 0; i < 10; i++) { const old = t.state, q = seed * 50 + i, x = id; let did; t.change((d) => { did = mutate(d, rng(q), next); }); id = x; mutate(plain, rng(q), next); must(canon(t.state) === canon(plain), "produce", seed, did, "\n" + canon(t.state), "\n" + canon(plain)); if (t.state !== old) log.push(canon(t.state)); freeze(t.state);
    if (did === "label" && old.rows.length > 1) must(t.state.rows.filter((q, j) => q !== old.rows[j]).length <= 1 && t.state.meta === old.meta, "shares", seed); }
  let at = log.length - 1; for (let i = 0; i < 30; i++) { if (r(3)) { t.undo(); at = Math.max(0, at - 1); } else { t.redo(); at = Math.min(log.length - 1, at + 1); } must(canon(t.state) === log[at], "travel", seed); }
}
console.log("1500 random programs: next state, undo and redo right, old states frozen, parts shared");
{ const r = rng(5), rows = Array.from({ length: 1100 }, (_, i) => i); let l = C.list(rows); for (let i = 0; i < 3000; i++) { const j = r(1100); rows[j] = i; l = C.set(l, j, i); must(C.get(l, r(1100)) !== undefined && C.get(l, j) === i, "blocks"); } must(rows.every((v, i) => C.get(l, i) === v), "blocks"); }
console.log(`${N} rows, one field of one row per step, memory on top of the first state:`);
for (const [k, n, steps] of [["array", "share, copy the list of rows", 1000], ["draft", "the same through a draft", 1000], ["blocks", "share, list in blocks of 32", 1000], ["records", "one state plus records", 1000], ["copies", "a whole copy each (100 steps)", 100], ["jods", "jods/history (100 steps)", 100]]) console.log(n.padEnd(32), execFileSync(process.execPath, ["--expose-gc", "--max-old-space-size=1500", fileURLToPath(import.meta.url), k, steps], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trimEnd());
const s = { rows: Array.from({ length: N }, (_, i) => row(i)) }; let i = 0; console.log("ms: draft with a direct index", ms(() => produce(s, (d) => { d.rows[5].n = ++i; }), 11), "| draft with find()", ms(() => produce(s, (d) => { d.rows.find((q) => q.id === 9000).n = ++i; }), 11), "| patch from a record", ms(() => patch(s, [{ p: ["rows", 9000, "n"], v: ++i }]), 11));
console.log("size: draft and timeline", await size(`export { timeline } from "./v/rec-time/time.js"`));
