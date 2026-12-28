// node scripts/trial/json.mjs [dist folders]: JSON.stringify(store), inside and outside of a subscriber: what it gives and how long it takes
import { resolve } from "node:path"; const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const v of process.argv[2] ? process.argv.slice(2) : ["dist"]) {
  const d = resolve(v); const { store, computed, json, onUpdate } = await import(d + "/index.js");
  const inner = store({ i: 1, get two() { return 2; } }), s = store({ a: 1, get b() { return this.a + 1; }, c: computed(() => 5), list: [{ x: 1 }], inner });
  const big = store({ rows: Array.from({ length: 10000 }, (_, id) => ({ id, title: "Row " + id, done: false, tags: ["a", "b"] })) });
  const t = (f) => { const a = []; for (let i = 0; i < 15; i++) { const t0 = performance.now(); f(i); a.push(performance.now() - t0); } return med(a).toFixed(1); };
  console.log(v.padEnd(6), JSON.stringify(s), "| json():", JSON.stringify(json(s)), "| 10,000 rows: JSON.stringify(store)", t(() => JSON.stringify(big)), "ms, of rows", t(() => JSON.stringify(big.rows)), "ms, json(store) after one write", t((i) => { big.rows[i].title = "x" + i; json(big); }), "ms");
  let n = 0; const stop = onUpdate(big, () => { n += JSON.stringify(big).length; }); await null;
  const a = []; for (let i = 0; i < 9; i++) { const t0 = performance.now(); big.rows[i].title = "y" + i; await null; await null; a.push(performance.now() - t0); } console.log("       in a subscriber:", med(a).toFixed(1), "ms a write"); stop();
}
