import { canon, copy, first, loadJods, ms, must, mutate, rng, row, size } from "../../records-kit.mjs"; import { openLog } from "./log.js";
class Stop extends Error {}
const disk = (quota, r) => { const m = new Map(); let left = Infinity; const d = { m, written: 0, stopIn: (n) => (left = n), used: () => [...m].reduce((s, [k, v]) => s + k.length + v.length, 0),
  tick(k, v) { if (left <= 0) throw new Stop("off"); if (--left <= 0) { if (v !== undefined && r(2)) m.set(k, v.slice(0, r(v.length + 1))); throw new Stop("off"); } },
  getItem: (k) => m.get(k) ?? null, setItem(k, v) { d.tick(k, v); if (d.used() - (m.get(k)?.length ?? 0) + v.length > quota) throw new Error("QuotaExceededError"); d.written += v.length; m.set(k, v); }, removeItem(k) { d.tick(); m.delete(k); } }; return d; };
let stops = 0, fulls = 0, ahead = 0, saves = 0;
for (let seed = 1; seed <= 2000; seed++) {
  const r = rng(seed), d = disk(seed % 2 ? Infinity : 1500 + r(3000), r); let id = 0; const next = () => ++id; let s = first(r, next), hist = [canon(s)], acked = -1;
  let log = openLog(d, "k", copy(s));
  for (let run = 0; run < 4; run++) {
    d.stopIn(r(60) + 1);
    try { for (let i = 0; i < 25; i++) { mutate(s, r, next); hist.push(canon(s)); saves++; if (log.save(copy(s))) acked = hist.length - 1; else fulls++; } d.stopIn(Infinity); }
    catch (e) { if (!e.message.startsWith("off")) throw e; stops++; }
    // The page is closed at any point. What comes back is a state that was there, not older than the last one that was confirmed.
    d.stopIn(Infinity); log = openLog(d, "k", JSON.parse(hist[0])); s = copy(log.state); const got = canon(s), at = hist.lastIndexOf(got);
    must(at >= Math.max(acked, 0), "load", seed, run, { at, acked }, got, hist[acked]); if (at > acked) ahead++;
    hist = hist.slice(0, at + 1); acked = acked < 0 ? -1 : at;
  }
}
console.log(`2000 disks, ${saves} saves, ${stops} stops at a random storage call (half with a cut-off value), ${fulls} saves without room: every load right, ${ahead} loads newer than confirmed`);
const base = await size(`export { store, json } from "jods"`), { store, json, persist } = await loadJods();
console.log("size:", await size(`export * from "./v/rec-log/log.js"`), "with diff | jods/persist on top of jods:", await size(`export { store, json } from "jods"; export { persist } from "jods/persist"`) - base);
const s = { rows: Array.from({ length: 1000 }, (_, i) => row(i + 1)) }, d = disk(Infinity), log = openLog(d, "k"); log.save(copy(s)); const start = d.written; let i = 0;
const edit = () => { s.rows = s.rows.map((q, j) => (j === i % 1000 ? { ...q, n: ++i } : q)); }; for (let k = 0; k < 500; k++) { edit(); log.save(s); }
console.log("1,000 rows, 500 edits: log wrote", Math.round((d.written - start) / 1000), "kB, a whole snapshot each time would be", Math.round((start * 500) / 1000), "kB; ms per save: log", ms(() => { edit(); log.save(s); }, 101), "JSON.stringify", ms(() => { edit(); JSON.stringify(s); }, 101));
const t = performance.now(); openLog(d, "k"); console.log("load ms", (performance.now() - t).toFixed(1), "keys", d.m.size);
// two logs on one key, as two tabs
{ const e = disk(Infinity), a = openLog(e, "k"), one = { x: 0, y: 0 }; a.save(one); const A = openLog(e, "k"), B = openLog(e, "k"); A.save({ x: 1, y: 0 }); B.save({ x: 0, y: 1 }); console.log("two tabs on one key:", JSON.stringify(openLog(e, "k").state), "(the change of tab A is lost)"); }
void [store, json, persist];
