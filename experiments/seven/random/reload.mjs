// A page shows after a reload what it showed before, with the same code. Whatever was deleted, replaced or moved before that.
//   node reload.mjs <folder of dist> <how many> [first number]      SEED=<number>: one program, with all its steps
import { join } from "node:path";
const [dist, runs = 2000, from = 1] = process.argv.slice(2), one = process.env.SEED;
const disk = new Map();
Object.assign(globalThis, { document: {}, localStorage: { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => void disk.set(k, String(v)), removeItem: (k) => void disk.delete(k), key: (i) => [...disk.keys()][i] ?? null, get length() { return disk.size; } } });
Object.defineProperty(localStorage, Symbol.iterator, { value: () => disk.keys() });
const { store, flush } = await import(join(dist, "index.js")), { persist: small } = await import(join(dist, "persist.js")), { persist: live } = await import(join(dist, "live.js"));
const see = (s) => JSON.stringify(sorted(JSON.parse(JSON.stringify(s)))), sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
let bad = 0, steps = 0;
const program = (seed, persist) => {
  let n = seed * 7919, id = 100; const rnd = (m) => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % m; };
  const keys = ["a", "b", "c", "d"], value = (deep) => [() => rnd(5), () => "xyz"[rnd(3)], () => null, () => rnd(2) > 0, () => (deep ? object(deep - 1) : 1), () => (deep ? list(deep - 1) : 2)][rnd(6)]();
  const object = (deep) => Object.fromEntries(keys.filter(() => rnd(2)).map((k) => [k, value(deep)])), list = (deep) => Array.from({ length: rnd(4) }, () => (rnd(3) ? { id: id++, ...object(deep) } : value(deep)));
  const code = JSON.stringify({ ...object(2), rows: list(1), byId: object(2) }), log = [`start ${code}`];
  let s, end; const open = () => { s = store(JSON.parse(code)); end = persist(s, "k"); };
  disk.clear(); open();
  const places = () => { const out = []; const walk = (v) => { if (v && typeof v === "object") { out.push(v); for (const k of Object.keys(v)) walk(v[k]); } }; walk(s); return out; };
  for (let i = 0; i < 25; i++) {
    const all = places(), at = all[rnd(all.length)], what = rnd(8); steps++;
    if (Array.isArray(at)) {
      if (what < 2) at.push({ id: id++, a: rnd(9) }); else if (what < 4 && at.length) at.splice(rnd(at.length), 1); else if (what === 4) at.reverse(); else if (what === 5 && at.length) at[rnd(at.length)] = value(1); else if (what === 6 && at.length > 1) at.unshift(JSON.parse(JSON.stringify(at.pop())));
    } else { const k = keys[rnd(4)]; if (at === s && what > 5) { if (rnd(2)) s.byId = object(2); else s.rows = list(1); } else if (what < 4) delete at[k]; else if (what === 4) at[k] = undefined; else at[k] = value(2); }
    log.push(`${Array.isArray(at) ? "list" : "object"} ${what} -> ${see(s)}`);
    if (!rnd(3)) flush();
    if (!rnd(4)) { flush(); const was = see(s); end(); open(); log.push("reload"); if (see(s) !== was) { log.push(`  was ${was}`, `  now ${see(s)}`, `  saved ${[...disk.values()].join("\n  ").replace(/[ \t]{20,}/g, "~")}`); end(); return log; } }
  }
  end();
};
for (const [name, persist] of [["jods/persist", small], ["jods/live", live]]) for (let seed = one ? +one : +from, last = one ? seed : seed + +runs - 1; seed <= last; seed++) {
  const log = program(seed, persist);
  if (log && ++bad <= 3) console.log(`${name}, SEED=${seed}\n${(one ? log : log.slice(-5)).join("\n")}`.slice(0, one ? 9000 : 900));
}
console.log(`${2 * runs} programs, ${steps} steps: ${bad} wrong`);
