// What random people do to the data. Used by shared-undo.mjs and network.mjs.
let seed = 1, id = 100, val = () => 0, odd = false;
// Names and values that can be mixed up with something inside of jods, or of JavaScript
const NAMES = ["ops", "sure", "all", "hi", "of", "done", "fix", "constructor", "toString", "length", "then", "0", "1", "-1", "", " s", "a.b", "a/b", "true", "null", "o", "c", "😀"];
const VALUES = ["", 0, -1.5, 1e21, true, false, null, "null", '{"ops":[1]}', '","ops":[', "a\nb", "\u2028", "😀", "\ud83d", " s", {}, [], [[]], { ops: 1, sure: { all: 1 } }, { length: 2 }];
const name = (usual) => (odd && coin(0.4) ? pick(NAMES) : usual);
/** The same seed gives the same program. makes: gives a new value each time. mean: every second program has odd names and values */
export const begin = (n, makes, mean) => { seed = n * 7919; id = 100; odd = !!mean && n % 2 === 1; val = odd ? () => (coin(0.3) ? structuredClone(pick(VALUES)) : makes()) : makes; };
export const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)], coin = (p = 0.5) => rnd() < p;
/** The data as text, with the keys in one order */
export const norm = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
export const start = () => ({
  n: 0, text: "a",
  user: { name: "Pip", tags: ["a"], address: { city: "Oak" } },
  map: { a: { v: 1 }, b: { v: 2, in: { x: 1 } } },
  list: [1, 2, 3, 4].map((id) => ({ id, t: "t" + id, done: false })),
  plain: [1, 2, 3], grid: [[0, 0], [0, 0]],
  nest: [{ id: "x", subs: [{ id: 1, n: 1 }, { id: 2, n: 2 }] }],
  sel: null,
});
const listOp = (l, item) => {
  const n = l.length, i = int(n + 1), j = int(Math.max(n, 1));
  pick([
    () => l.push(item()), () => l.unshift(item()), () => l.splice(i, 0, item(), item()),
    () => n && l.splice(j, 1), () => n && l.splice(j, 1),
    () => { if (n) l.splice(int(n), 0, l.splice(j, 1)[0]); },
    () => { if (n > 1) { const a = l[0], b = l[j]; l[0] = b; l[j] = a; } },
    () => coin(0.3) && l.reverse(), () => coin(0.2) && (l.length = 0),
  ])();
};
/** Changes something. big: also what is less usual, like lists without ids, whole objects, or the same object at two places */
export const change = (s, big) => {
  const row = (l) => { const r = l?.length && pick([...l]); return r && typeof r === "object" ? r : 0; };
  const key = () => pick(Object.keys(s.map || { z: 1 }).sort()) ?? "z";
  const item = () => ({ id: odd && coin(0.3) ? String(++id) : ++id, t: val(), done: false, ...(odd && coin(0.2) ? { [name("y")]: val() } : {}), ...(coin(0.2) ? { subs: [{ id: 1, n: 0 }] } : {}) });
  pick([
    () => (s.n = val()), () => (s.text = val()),
    () => s.user && (s.user.name = val()), () => s.user?.address && (s.user.address.city = val()),
    () => s.map && (s.map[name("k" + int(4))] = { v: val(), ...(odd ? { [name("w")]: val() } : {}) }), () => s.map && delete s.map[key()],
    () => { const x = s.map?.[key()]; if (x && typeof x === "object") x.v = val(); },
    () => s.list?.push && listOp(s.list, item), () => s.list?.push && listOp(s.list, item),
    () => { const r = row(s.list); if (r) r.done = val(); }, () => { const r = row(s.list); if (r) r.t = val(); },
    () => { const r = row(s.list); const k = name("x"); if (r) { r[k] = val(); if (coin(0.2)) delete r[k]; } },
    () => { const r = row(s.nest), q = r && row(r.subs); if (q) q.n = val(); },
    () => { const r = row(s.nest); if (r?.subs?.push) listOp(r.subs, () => ({ id: ++id, n: val() })); },
    ...(big ? [
      () => s.user?.tags?.push && listOp(s.user.tags, val), () => s.plain?.push && listOp(s.plain, val),
      () => s.user?.tags?.push && listOp(s.user.tags, () => pick(["a", "b", "c", "d", "e", ""])), () => { const t = s.user?.tags, i = int(t?.length || 1); if (t?.[i]) t[i] = coin(0.7) ? t[i] + pick(["x", "y"]) : val(); },
      () => { const r = s.grid?.[int(2)]; if (r?.length) r[int(2)] = val(); },
      () => (s["free" + int(3)] = pick([val, () => ({ v: val(), w: { x: val() } }), () => [val(), { id: ++id, n: val() }], () => null])()),
      () => delete s["free" + int(3)],
      () => { if (s.list?.length) { const i = int(s.list.length), r = s.list[i]; s.list[i] = coin() ? { ...r, t: val() } : { id: r?.id ?? ++id, t: val() }; } },
      () => (s.sel = coin(0.3) ? null : row(s.list) || null), () => s.sel && (s.sel.t = val()),
      () => (s.list = (s.list || []).filter((x) => x && !x.done)),
      () => (s.user = { name: val(), tags: [], address: { city: val() } }),
      () => coin(0.2) && delete s[pick(["user", "map", "list", "plain"])],
      () => coin(0.2) && s.list?.push && s.list.push(coin() ? { t: "no id" } : 5),
      () => { if (coin(0.2)) { const r = row(s.list); if (r) r.id = ++id; } },
    ] : []),
  ])();
};
