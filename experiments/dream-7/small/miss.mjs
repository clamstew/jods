// Does a subscriber miss a call? node miss.mjs <build>
const { store, onUpdate, computed } = await import(process.argv[2] + "/dist/index.js");
// Subscriber A reads s.o and is stopped by another one while that one runs. Then B reads s.o. Then ...
let found = 0;
const names = ["stop-inside", "stop-inside-then-write", "computed"];
for (let mode = 0; mode < 4000; mode++) {
  let x = mode * 7919 + 1; const rnd = (n) => (x = (x * 48271) % 2147483647) % n;
  const s = store({ o: { p: 0 }, n: 0 }), t = store({ s, z: 0 }), log = []; let calls = {}, id = 0; const subs = new Map();
  const steps = { listenO() { const me = ++id; calls[me] = 0; subs.set(me, onUpdate(s, () => { calls[me]++; void s.o; })); return me; },
    listenStops() { const me = ++id; let c = 0; subs.set(me, onUpdate(t, () => { void t.z; void s.o; if (++c === 2) { const k = [...subs.keys()].find((k) => k < me); if (k) { subs.get(k)(); subs.delete(k); log.push(`(stop ${k} inside of ${me})`); } } })); return me; },
    z() { t.z++; }, n() { s.n++; }, o() { s.o = { p: 1 }; }, stop() { const k = [...subs.keys()][rnd(subs.size || 1)]; subs.get(k)?.(); subs.delete(k); return k; } };
  for (let i = 0; i < 9; i++) { const k = Object.keys(steps)[rnd(6)]; const r = steps[k](); log.push(k + (r ? " " + r : ""));
    const before = { ...calls }; s.o.p++; for (const k of subs.keys()) if (k in calls && calls[k] === before[k]) { found++; if (found < 4) console.log("MISSED by", k, "after:", log.join(", ")); } }
}
console.log(process.argv[2].split("/").pop(), "missed calls:", found);
