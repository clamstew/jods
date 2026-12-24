// node it-build.mjs && node --expose-gc it-tabs.mjs [sessions]: open tabs that share one saved text, then sizes next to a list of deleted items
import { store, history, sync, save, load, persist } from "./it-lib.mjs";
const N = +process.argv[2] || 2000, J = JSON.stringify, canon = (v) => J(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
const start = () => ({ a: [{ id: 1, t: "one" }, { id: 2, t: "two" }], b: [], n: 0 });
let differ = 0, lost = 0;
for (let seed = 1; seed <= N; seed++) {
  let q = (seed * 2654435761) >>> 0 || 1; const r = (n) => ((q ^= q << 13), (q >>>= 0), (q ^= q >>> 17), (q ^= q << 5), (q >>>= 0), q % n);
  const box = {}, storage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }, tabs = [0, 1, 2].map(() => { const s = store(start()); return { s, stop: persist(s, "k", { storage }) }; }), made = new Set(["one", "two"]);
  const save1 = (t) => { t.stop(); t.stop = persist(t.s, "k", { storage }); };
  for (let k = 0; k < 25; k++) {
    const t = tabs[r(3)], l = r(2) ? t.s.a : t.s.b, m = l === t.s.a ? t.s.b : t.s.a, i = l.length ? r(l.length) : 0;
    [() => { const id = seed + "_" + k; l.push({ id, t: id }); made.add(id); }, () => { if (l[i]) l[i].x = k; }, () => { if (l[i]) m.unshift(l.splice(i, 1)[0]); }, () => { if (l[i]) made.delete(l.splice(i, 1)[0].t); }, () => l.reverse(), () => { t.s.n = k; }, () => save1(t), () => save1(t),
      () => { t.stop(); t.s = store(start()); t.stop = persist(t.s, "k", { storage }); }][r(9)]();
  }
  for (let k = 0; k < 2; k++) tabs.forEach(save1);
  const all = tabs.map((t) => canon(t.s)); if (new Set(all).size > 1) differ++;
  const here = new Set([...tabs[0].s.a, ...tabs[0].s.b].map((x) => x.t)); if ([...made].some((x) => !here.has(x)) || here.size !== tabs[0].s.a.length + tabs[0].s.b.length) lost++;
  tabs.forEach((t) => t.stop());
}
console.log(`${N} sessions of 3 tabs with one saved text: ${differ} differ, ${lost} with a lost or doubled item`);
const link = (a, b) => { const A = new EventTarget(), B = new EventTarget(), q = [], o = { bytes: 0 }; A.send = (d) => { o.bytes += d.length; q.push([B, d]); }; B.send = (d) => { o.bytes += d.length; q.push([A, d]); }; const x = sync(a, A), y = sync(b, B); o.pump = () => { while (q.length) { const [t, d] = q.shift(); t.dispatchEvent(Object.assign(new Event("message"), { data: d })); } }; o.off = () => { x(); y(); }; return o; };
const mb = () => { gc(); gc(); return process.memoryUsage().heapUsed / 1e6; }, m0 = mb(), a = store({ l: [{ id: 0, t: "x" }] }), b = store({ l: [{ id: 0, t: "x" }] }), l = link(a, b); l.pump(); l.bytes = 0; let ms = performance.now();
for (let i = 1; i <= 20000; i++) { a.l.push({ id: i, t: "todo " + i, done: false }); a.l.at(-1).done = true; a.l.pop(); l.pump(); }
ms = performance.now() - ms; const show = (t) => { const l2 = link(a, store({ l: [] })); console.log(`${t}: saved ${save(a).length} letters, a new connection sends ${l2.bytes}, memory of both sides ${(mb() - m0).toFixed(1)} MB`); l2.off(); };
console.log(`20,000 items made, edited, deleted: ${(l.bytes / 20000).toFixed(0)} letters for each, ${ms.toFixed(0)} ms`); show("  the same day"); const real = Date.now; Date.now = () => real() + 40 * 864e5; save(b); show("  40 days later");
for (const n of [100, 1000]) { const s = store({ l: Array.from({ length: n }, (_, i) => ({ id: i, t: "todo " + i, done: false })) }); save(s); const one = save(s).length; s.l.forEach((x) => { x.done = true; }); const two = save(s).length; const e = store({ l: [] }); save(e); for (let i = 0; i < n; i++) e.l.push({ id: i, t: "todo " + i, done: false }); console.log(`${n} todos: JSON ${J(s).length}, saved from the start ${one}, each edited at once ${two}, each added on its own ${save(e).length}`); }
