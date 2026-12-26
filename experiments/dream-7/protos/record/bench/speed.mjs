// node --expose-gc bench/speed.mjs: one write, 1,000 writes, memory for each row, with and without the parts, next to jods 5.0.5
import { load } from "../test/build.mjs"; import { join } from "node:path";
const dist = join(import.meta.dirname, "../../../main/dist"), jods = {};
class Storage { constructor() { for (const k of ["setItem", "getItem", "removeItem", "key", "clear"]) Object.defineProperty(this, k, { enumerable: false, value: Storage.prototype[k] }); }
  setItem(k, v) { this[k] = String(v); } getItem(k) { return this[k] ?? null; } removeItem(k) { delete this[k]; } key(i) { return Object.keys(this)[i]; } get length() { return Object.keys(this).length; } clear() { for (const k of Object.keys(this)) delete this[k]; } }
Object.defineProperty(globalThis, "localStorage", { value: new Storage(), configurable: true });
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.window ??= globalThis; globalThis.document ??= { addEventListener() {}, removeEventListener() {} };
const r = await load();
Object.assign(jods, await import(join(dist, "index.js")), await import(join(dist, "history.js")), await import(join(dist, "persist-local.js")), await import(join(dist, "sync.js")));
const make = (n) => Array.from({ length: n }, (_, i) => ({ id: "row-" + i, label: "acorn " + i, n: 0, done: false }));
const turn = () => new Promise((done) => setImmediate(done));
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
/** Middle of 15 rounds, in microseconds for each call. */
async function time(fn, times = 2000) { const all = []; for (let i = 0; i < 18; i++) { const from = performance.now(); for (let k = 0; k < times; k++) { const p = fn(i * times + k); if (p) await p; } all.push(((performance.now() - from) / times) * 1000); await turn(); } return median(all.slice(3)); }
const us = (x) => (x < 10 ? x.toFixed(2) : x < 1000 ? x.toFixed(0) : (x / 1000).toFixed(1) + " ms");
const row = (name, a, b) => console.log(name.padEnd(62), String(a).padStart(10), String(b).padStart(10));
const both = async (name, mine, theirs, times) => { localStorage.clear(); const a = await time(mine(), times); localStorage.clear(); const b = theirs ? await time(theirs(), times) : null; row(name, us(a), b == null ? "-" : us(b)); };
const micro = () => Promise.resolve();

row("microseconds", "record", "jods 5.0.5");
for (const n of [1000, 10000]) {
  console.log(`-- ${n} rows`);
  await both("a write, nobody listens", () => { const s = r.state({ rows: make(n) }), one = s.rows[n >> 1]; return (i) => { one.n = i; }; }, () => { const s = jods.store({ rows: make(n) }), one = s.rows[n >> 1]; return (i) => { one.n = i; }; });
  await both("a write and its turn, nobody listens", () => { const s = r.state({ rows: make(n) }), one = s.rows[n >> 1]; return (i) => { one.n = i; return micro(); }; }, () => { const s = jods.store({ rows: make(n) }), one = s.rows[n >> 1]; return (i) => { one.n = i; return micro(); }; });
  await both("a write and its turn, with undo", () => { const s = r.state({ rows: make(n) }); r.history(s); const one = s.rows[n >> 1]; return (i) => { one.n = i; return micro(); }; }, () => { const s = jods.store({ rows: make(n) }); jods.history(s); return (i) => { s.rows[n >> 1].n = i; return micro(); }; }, n > 1000 ? 100 : 1000);
  await both("... with undo and saving (jods saves 100 ms later)", () => { const s = r.state({ rows: make(n) }); r.save(s, "k"); r.history(s); const one = s.rows[n >> 1]; return (i) => { one.n = i; return micro(); }; }, () => { const s = jods.store({ rows: make(n) }); jods.persist(s, "k"); jods.history(s); return (i) => { s.rows[n >> 1].n = i; return micro(); }; }, n > 1000 ? 100 : 1000);
  await both("... with undo, saving and sync", () => { const s = r.state({ rows: make(n) }); r.save(s, "k"); r.history(s); r.sync(s, () => {}); const one = s.rows[n >> 1]; return (i) => { one.n = i; return micro(); }; }, null, n > 1000 ? 100 : 1000);
  await both("push and its turn, with undo", () => { const s = r.state({ rows: make(n) }); r.history(s); return (i) => { s.rows.push({ id: "x" + i, label: "x", n: 0, done: false }); return micro(); }; }, () => { const s = jods.store({ rows: make(n) }); jods.history(s); return (i) => { s.rows.push({ id: "x" + i, label: "x", n: 0, done: false }); return micro(); }; }, 50);
}
console.log("-- 1,000 writes to 1,000 rows in one turn");
const each = (s) => (i) => { for (const one of s.rows) one.n = i; return micro(); };
await both("nobody listens", () => each(r.state({ rows: make(1000) })), () => each(jods.store({ rows: make(1000) })), 5);
await both("with undo (jods: 1,000 steps)", () => { const s = r.state({ rows: make(1000) }); r.history(s); return each(s); }, null, 5);
console.log("-- making it");
await both("1,000 rows", () => () => { r.state({ rows: make(1000) }).rows[0].n = 1; }, () => () => { jods.store({ rows: make(1000) }).rows[0].n = 1; }, 5);
await both("1,000 rows, all read once", () => () => { for (const x of r.state({ rows: make(1000) }).rows) x.label; }, () => () => { for (const x of jods.store({ rows: make(1000) }).rows) x.label; }, 5);

const kept = [];
const memory = async (make) => { for (let i = 0; i < 5; i++) { gc(); await turn(); } const a = process.memoryUsage().heapUsed; kept.push(make()); for (let i = 0; i < 5; i++) { gc(); await turn(); } return (process.memoryUsage().heapUsed - a) / 20000; };
const N = 20000, read = (s) => { for (const x of s.rows) x.label; return s; };
const plain = await memory(() => ({ rows: make(N) }));
console.log(`\nmemory for each row on top of plain data (${Math.round(plain)} B), ${N} rows that were all read`);
row("the state", Math.round((await memory(() => read(r.state({ rows: make(N) })))) - plain) + " B", Math.round((await memory(() => read(jods.store({ rows: make(N) })))) - plain) + " B");
row("with undo", Math.round((await memory(() => { const s = read(r.state({ rows: make(N) })); return [s, r.history(s)]; })) - plain) + " B", Math.round((await memory(() => { const s = read(jods.store({ rows: make(N) })); return [s, jods.history(s)]; })) - plain) + " B");

console.log("\nwhat is saved");
for (const n of [1000, 10000]) {
  localStorage.clear(); const s = r.state({ rows: [] }); r.save(s, "k"); s.rows = make(n); await turn();
  const size = () => Object.entries(localStorage).reduce((sum, [k, v]) => sum + k.length + v.length, 0), json = JSON.stringify(s).length;
  const once = size(); localStorage.clear(); const t = r.state({ rows: [] }); r.save(t, "k"); for (const x of make(n)) { t.rows.push(x); if (n < 5000 || Math.random() < 0.02) await turn(); } await turn();
  const log = r.logOf(t); const from = performance.now(); const text = JSON.stringify(log.since()); const took = performance.now() - from;
  const start = performance.now(); const u = r.state({ rows: [] }); r.save(u, "k"); const loaded = performance.now() - start;
  if (JSON.stringify(u) != JSON.stringify(t)) throw new Error("not the same after loading");
  console.log(`${n} rows: JSON ${json}, saved ${once} when they came at once, ${text.length} when added one by one. Everything written once: ${took.toFixed(1)} ms, loaded: ${loaded.toFixed(1)} ms`);
}
