// Time to read two keys of 1,000 rows in a view, and to write one of them. Microseconds, median. node parts/reads.mjs
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], tick = () => new Promise((d) => setTimeout(d));
const make = () => ({ selected: 0, rows: Array.from({ length: 1000 }, (_, i) => ({ id: i, label: "nut " + i })) });
const sum = (s) => { let n = 0; for (const r of s.rows) n += r.label.length + r.id; return n; };
const time = (fn, n = 300) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); fn(i); t.push((performance.now() - a) * 1e3); } return med(t).toFixed(1).padStart(9); };
console.log("".padEnd(16) + " in view  outside   1 write  first read in a view (us)");
const raw = make(); console.log("plain objects".padEnd(16) + time(() => sum(raw)).repeat(2));
for (const v of ["floor", "floor-eager", "versions", "accessors", "methods", "signals", "per-object", "getters"]) {
  const { store, watch } = await import(`../v/${v}/lib.js`);
  const cold = []; for (let k = 0; k < 40; k++) { const s = store(make()); let a; const go = () => { a = performance.now(); sum(s); cold.push((performance.now() - a) * 1e3); }; watch ? watch(go) : go(); }
  const s = store(make()); let inside = "";
  if (watch) { const t = []; let bump; const s2 = store({ n: 0, ...make() }); watch(() => { s2.n; const a = performance.now(); sum(s2); t.push((performance.now() - a) * 1e3); }); for (let i = 0; i < 200; i++) { s2.n++; await tick(); } inside = med(t).toFixed(1).padStart(9); } else inside = time(() => sum(s));
  const w = v === "methods" ? "   throws" : time((i) => { s.rows[i].label = "x" + i; }, 300);
  console.log(v.padEnd(16) + inside + time(() => sum(s)) + w + med(cold).toFixed(1).padStart(10));
}
const { same } = await import("../v/dirty/lib.js");
for (const n of [1000, 10000, 100000]) { const rows = Array.from({ length: n }, (_, i) => ({ id: i, label: "nut " + i, n: i, done: false, tags: [{ name: "a" }] })), copy = structuredClone(rows); console.log(`dirty check, ${n} rows of 5 keys and a tag, nothing changed`.padEnd(60), time(() => same(rows, copy), 60), "us"); }
