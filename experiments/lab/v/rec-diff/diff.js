// A record is { p: path, v: new, o: old }. A missing v is a delete. In a path, a row is named by its `id`.
// A record with `l` is about a row in a list: `a` is the id of the row before it, `b` the same before the change.
// No v and no o: the row moved.
const isObj = (v) => v && typeof v === "object";
export const byId = (l) => {
  if (!Array.isArray(l)) return;
  const m = new Map();
  for (const r of l) { if (r?.id === undefined || m.has(r.id)) return; m.set(r.id, r); }
  return m;
};
/** The most rows that can stay where they are: the longest rising run of old positions. */
const staying = (pos) => {
  const ends = [], prev = [];
  pos.forEach((p, i) => {
    let lo = 0, hi = ends.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (pos[ends[m]] < p) lo = m + 1; else hi = m; }
    prev[i] = ends[lo - 1]; ends[lo] = i;
  });
  const keep = new Set();
  for (let i = ends.at(-1); i !== undefined; i = prev[i]) keep.add(i);
  return keep;
};
/** Records that turn `a` into `b`, two plain snapshots. Parts that are the same object are skipped. */
export const diff = (a, b, p = [], out = []) => {
  if (Object.is(a, b)) return out;
  const A = byId(a), B = byId(b);
  if (A && B) {
    const w = a.map((r) => r.id);
    for (let i = w.length; i--; ) if (!B.has(w[i])) { out.push({ p: [...p, w[i]], o: a[i], b: w[i - 1], l: 1 }); w.splice(i, 1); }
    const pos = new Map(w.map((id, i) => [id, i])), old = b.filter((r) => pos.has(r.id)), keep = staying(old.map((r) => pos.get(r.id)));
    let i = -1, k = 0, last;
    for (const r of b) {
      const id = r.id, path = [...p, id];
      if (!pos.has(id)) { out.push({ p: path, v: r, a: last, l: 1 }); w.splice(++i, 0, id); }
      else {
        if (keep.has(k++)) i = w.indexOf(id, i + 1);
        else {
          const f = w.indexOf(id);
          out.push({ p: path, a: last, b: w[f - 1], l: 1 });
          w.splice(f, 1); if (f <= i) i--; w.splice(++i, 0, id);
        }
        diff(A.get(id), r, path, out);
      }
      last = id;
    }
  } else if (isObj(a) && isObj(b) && !Array.isArray(a) && !Array.isArray(b)) for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], [...p, k], out);
  else if (!isObj(a) || !isObj(b) || JSON.stringify(a) !== JSON.stringify(b)) out.push({ p, v: b, o: a });
  return out;
};
const at = (l, id) => l.findIndex((r) => r?.id === id);
const clone = (v) => (isObj(v) ? structuredClone(v) : v);
/** Writes records into `s`, plain or a store, with normal writes. A record for a part that is gone does nothing. */
export const apply = (s, recs) => {
  for (const { p, v, o, a, l } of recs) {
    let t = s, k = p.at(-1);
    for (let i = 0; i < p.length - 1; i++) t = Array.isArray(t) ? t[at(t, p[i])] : t?.[p[i]];
    if (!isObj(t) || !l === Array.isArray(t)) continue;
    if (l) {
      const i = at(t, k), r = v === undefined && o === undefined ? t[i] : clone(v);
      if (i >= 0) t.splice(i, 1);
      if (r) t.splice(a === undefined ? 0 : at(t, a) + 1 || t.length, 0, r);
    } else if (v === undefined) delete t[k];
    else t[k] = clone(v);
  }
  return s;
};
export const invert = (recs) => recs.map(({ p, v, o, a, b, l }) => ({ p, v: o, o: v, a: b, b: a, l })).reverse();
/** `s[key] = next` for whole new arrays or objects: only what differs is written, rows keep their identity. */
export const assign = (s, key, next, now = s[key]) => apply(s, diff(now, next, [key]));
