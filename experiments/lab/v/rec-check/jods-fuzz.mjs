// One side writes each key, messages in order: jods/sync promises that both sides end equal. More kinds of writes than check.js has.
import { canon, copy, first, load, mutate, rng } from "../../records-kit.mjs";
const { store, json, sync, history, persist, batch } = await load(`export { store, json } from "jods"; export { sync } from "jods/sync"; export { history } from "jods/history"; export { persist } from "jods/persist"; export { batch } from "jods/batch";`);
const extra = (s, r, next) => { const o = s.meta, v = [null, 0, "", false, {}, { a: null }, { d: { e: 1 } }, { l: [1, 2] }, "x", 7][r(10)]; // no list where an object was: the docs exclude it
  const l = s.meta.list; ({ 0: () => (o["k" + r(3)] = v), 1: () => delete o["k" + r(3)], 2: () => (o.list = [1, 2, 3].slice(r(3))), 3: () => l?.push(v), 4: () => l?.shift(), 5: () => l && (l[r(l.length + 1)] = v), 6: () => l?.splice(r(3), r(2), v, v), 7: () => { if (l) l.length = r(l.length + 1); }, 8: () => { const x = s.rows[0]; if (x) x.extra = v; }, 9: () => { const x = s.rows[0]; if (x) delete x.extra; }, 10: () => l?.reverse(), 11: () => { s["top" + r(2)] = v; }, 12: () => delete s["top" + r(2)] })[r(13)](); void next; };
const tick = () => new Promise((d) => queueMicrotask(d));
const play = async (seed, cuts, trace) => {
  const r = rng(seed); let id = 0; const next = () => ++id, a = first(r, next, 3), s = [0, 1].map(() => store(copy(a))), q = [[], []], socks = [0, 1].map((i) => ({ send: (m) => q[1 - i].push(m), onmessage: null })), stop = socks.map((k, i) => sync(k, s[i], { throttleMs: 0, onError: (e) => { throw e; } }));
  for (let i = 0; i < 12; i++) { const R = rng(seed * 131 + i), kind = R(3); if (cuts.has(i)) continue; const before = canon(json(s[0]));
    if (kind === 0) { mutate(s[0], R, () => 100 + i); } else if (kind === 1) extra(s[0], R, next); else if (q[1].length) socks[1].onmessage({ data: q[1].shift() }); await tick(); if (trace) console.log(i, kind, before, "->", canon(json(s[0]))); }
  while (q[1].length) { const d = q[1].shift(); if (trace) console.log("message", d); socks[1].onmessage({ data: d }); await tick(); } stop.forEach((f) => f());
  const [x, y] = s.map((k) => canon(json(k))); return x === y ? null : [x, y];
};
const found = new Map(); let bad = 0; const N = +process.argv[2] || 3000;
for (let seed = 1; seed <= N; seed++) { let w; try { w = await play(seed, new Set()); } catch (e) { w = [e.message]; } if (!w) continue; bad++; if (found.size > 3 || bad > 30) continue; const cuts = new Set(); for (let i = 0; i < 12; i++) { cuts.add(i); let k; try { k = await play(seed, cuts); } catch (e) { k = [e.message]; } if (!k) cuts.delete(i); } if (!found.size || cuts.size > Math.max(...[...found.values()].map((c) => c.size)) - 1) found.set(seed, cuts); }
console.log(`sync, one writer: ${bad} of ${N} differ`); const best = [...found].sort((a, b) => b[1].size - a[1].size)[0]; if (best) { try { console.log(await play(best[0], best[1], true)); } catch (e) { console.log(e.stack); } }
// history: undo everything, redo everything
let h1 = 0, shown; for (let seed = 1; seed <= N; seed++) { const r = rng(seed); let id = 0; const next = () => ++id, s = store(first(r, next, 3)), h = history(s, { maxEntries: 999 }), log = [canon(json(s))], did = []; for (let i = 0; i < 1 + (seed % 6); i++) { const R = rng(seed * 77 + i); batch(s, () => { if (R(2)) did.push(mutate(s, R, next)); else { extra(s, R, next); did.push("extra"); } }); const now = canon(json(s)); if (now !== log.at(-1)) log.push(now); }
  const back = []; const seen = []; let n = 0; seen.push(canon(json(s))); while (h.canBack && n++ < 99) { h.back(); const c = canon(json(s)); if (c !== seen.at(-1)) seen.push(c); } if (seen.join() !== log.toReversed().join()) { h1++; if (!shown || did.length < shown.length) { shown = did; globalThis.w = [seen, log.toReversed()]; } } void back; }
console.log(`history: ${h1} of ${N} undo to something else`, shown || ""); if (shown) console.log(globalThis.w);
void persist;
