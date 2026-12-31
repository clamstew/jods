// node scripts/fuzz/json.mjs <folder with dist> [seconds] [first program]
// Random programs for json(): every copy must equal the data of now, also inside subscribers, and each change must be heard.
import { pathToFileURL } from "node:url";
const d = pathToFileURL(process.argv[2] + "/dist/"); const { store, json, computed, onUpdate, flush = () => {} } = await import(d + "index.js"); const { batch } = await import(d + "batch.js");
const end = Date.now() + 1000 * (+process.argv[3] || 40); let seed = +process.argv[4] || 1, n = 0, bad = {}, first = {};
const plain = (s, inner, other) => ({ n: s.n, rows: s.rows.map(row), sel: s.sel ? row(s.sel) : null, map: Object.fromEntries(Object.entries(s.map).map(([k, v]) => [k, row(v)])), inner: { m: inner.m, list: inner.list.map(row), mine: inner.m + inner.list.length, size: inner.list.length }, sum: s.rows.reduce((a, r) => a + r.v, 0) + s.n, far: other.q.v, pick: s.rows[0] ? row(s.rows[0]) : null, got: s.n * 2 + other.k, own: s.n + s.rows.length });
const row = (r) => ({ v: r.v, sub: { t: r.sub.t } });
const T = JSON.stringify, note = (k, what) => { bad[k] = (bad[k] || 0) + 1; first[k] ||= what; };
while (Date.now() < end) {
  const start = seed++; let x = (start * 2654435761) >>> 0; const rnd = (m) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % m; };
  const R = () => ({ v: rnd(5), sub: { t: rnd(5) } });
  const other = store({ q: { v: 0 }, k: 0 }), inner = store({ m: 0, list: [R()], get mine() { return this.m + this.list.length; }, size: computed(function () { return this.list.length; }) });
  const s = store({ n: 0, rows: [R(), R(), R()], sel: null, map: { a: R() }, inner, sum: computed(() => s.rows.reduce((a, r) => a + r.v, 0) + s.n), far: computed(() => other.q.v), pick: computed(() => s.rows[0] ?? null), get got() { return s.n * 2 + other.k; }, get own() { return this.n + this.rows.length; } });
  let seen, seen2; const all = computed(() => T(json(s))); const kind = rnd(4);
  if (kind & 1) onUpdate(s, () => { const c = json(s); seen = T(c); });
  if (kind & 2) onUpdate(other, () => { seen2 = all(); }); // json(s) itself would not wake it: a subscriber that takes another store as a whole follows only its own
  const log = [];
  const step = () => { const o = rnd(17), i = rnd(4), r = s.rows[i % (s.rows.length || 1)]; log.push(o + ":" + i);
    if (o === 16) s.sel = r ? (rnd(2) ? json(json(r)) : json(r)) : null; // a copy goes back into the store, and is changed there
    else if (o === 0) s.n++; else if (o === 1 && r) r.v = rnd(9); else if (o === 2 && r) r.sub.t = rnd(9); else if (o === 3) s.rows.push(R()); else if (o === 4) s.rows.splice(i, 1); else if (o === 5) s.sel = r || null; else if (o === 6 && s.sel) s.sel.sub.t = rnd(9);
    else if (o === 7) s.map["k" + i] = r || R(); else if (o === 8) delete s.map["k" + i]; else if (o === 9) inner.m++; else if (o === 10 && inner.list[0]) inner.list[0].sub.t = rnd(9); else if (o === 11) inner.list.push(R()); else if (o === 12) other.q.v = rnd(9); else if (o === 13) other.k = rnd(9); else if (o === 14) s.rows.reverse(); else if (o === 15) { const q = rnd(4); if (q === 0) json(s.rows); else if (q === 1 && r) json(r); else if (q === 2) json(inner); else other.q = { v: rnd(9) }; } };
  for (let i = 0; i < 14; i++) {
    if (rnd(5) === 0) batch(s, () => { step(); if (rnd(2)) json(s); step(); }); else step();
    flush();
    const want = T(plain(s, inner, other));
    if (rnd(3)) { const c = json(s), got = T(c); if (got !== want) { note("json(s) is wrong", start + " " + log + "\n" + got + "\n" + want); break; } }
    if (rnd(4) === 0 && T(json(s.rows)) !== T(s.rows.map(row))) { note("json(part) is wrong", start + " " + log); break; }
    if (rnd(4) === 0 && all() !== want) { note("computed with json(s) is old", start + " " + log + "\n" + all() + "\n" + want); break; }
    if (kind & 1 && seen !== want) { note("a subscriber missed a change", start + " " + log + "\n" + seen + "\n" + want); break; }
    if (kind & 2 && seen2 !== want) { note("a subscriber of another store missed a change", start + " " + log + "\n" + seen2 + "\n" + want); break; }
  }
  n++;
}
console.log(n, "programs", T(bad)); for (const k in first) console.log("==", k, "\n" + first[k].slice(0, 900));
