// A plain model: every turn is a list of small changes with the time when they were made. At the end they are made again in that order on plain data.
const kind = (v) => (v && typeof v === "object" ? (Array.isArray(v) ? 2 : 1) : 0);
const idOf = (x) => (typeof x === "string" ? x || undefined : x?.id);
export const ids = (l) => { const m = new Map(l.map((x) => [idOf(x), x])); return !m.has(undefined) && m.size === l.length && l.every((x) => ["string", "number"].includes(typeof idOf(x))) ? m : undefined; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** What is different from a to b, as small changes. undo: a row that comes back is the one that was there, with what others did in it */
export const diff = (a, b, path = [], undo = false, out = []) => {
  if (eq(a, b)) return out;
  const k = kind(a);
  if (!k || k !== kind(b) || a.id !== b.id) out.push({ set: path, v: b });
  else if (k === 1) {
    for (const x in b) if (!Object.hasOwn(a, x)) out.push(undo ? { back: [...path, x], v: b[x] } : { set: [...path, x], v: b[x] }); else diff(a[x], b[x], [...path, x], undo, out);
    for (const x in a) if (!Object.hasOwn(b, x)) out.push({ del: [...path, x] });
  } else {
    const A = ids(a), B = ids(b);
    if (!A || !B || (a.length === b.length && b.some((x, i) => typeof x === "string" && x !== a[i] && !A.has(x) && !B.has(idOf(a[i]))))) {
      if (!A && !B && a.length === b.length) b.forEach((x, i) => diff(a[i], x, [...path, i], undo, out));
      else out.push({ set: path, v: b });
    } else {
      for (const [id, x] of B) if (A.has(id)) diff(A.get(id), x, [...path, [id]], undo, out); else out.push(undo ? { back: [...path, [id]], v: x } : { set: [...path, [id]], v: x });
      for (const id of A.keys()) if (!B.has(id)) out.push({ del: [...path, [id]] });
    }
  }
  return out;
};
// the model's data: {v} a value, or {o: Map key→node} with kind, hidden: gone
const node = (v) => { const k = kind(v); if (!k) return { v }; if (k === 1) return { k, m: new Map(Object.entries(v).filter(([, x]) => x !== undefined).map(([a, x]) => [a, node(x)])) }; const I = ids(v); return I ? { k: 3, m: new Map([...I].map(([a, x]) => [a, node(x)])) } : { k: 2, m: new Map(v.map((x, i) => [i, node(x)])) }; };
export class Model {
  constructor(begin) { this.root = node(begin); }
  find(path) { let p = this.root; for (const s of path) { if (!p?.m || (Array.isArray(s) ? p.k !== 3 : typeof s === "number" ? p.k !== 2 : p.k !== 1)) return; p = p.m.get(Array.isArray(s) ? s[0] : s); } return p; }
  apply(op) {
    const path = op.set || op.del || op.back;
    if (!path.length) { this.root = node(op.v); return; }
    const last = path.at(-1), up = this.find(path.slice(0, -1)), key = Array.isArray(last) ? last[0] : last;
    if (!up?.m) return;
    if (Array.isArray(last) ? up.k !== 3 : typeof last === "number" ? up.k !== 2 : up.k !== 1) return;
    const old = up.m.get(key);
    if (op.del) { if (old) old.gone = true; else if (false) up.m.set(key, { gone: true }); return; }
    if (op.back) { if (old) old.gone = false; else this.unsure = true; return; }
    up.m.set(key, node(op.v));
  }
  get(p = this.root) { if (!p.m) return p.v; const list = [...p.m].filter(([, x]) => !x.gone); return p.k === 1 ? Object.fromEntries(list.map(([k, x]) => [k, this.get(x)])) : list.map(([, x]) => this.get(x)); }
}
/** The same data, whatever the order of rows and keys */
export const loose = (v) => { const k = kind(v); if (!k) return v === undefined ? null : v; if (k === 1) return Object.fromEntries(Object.keys(v).filter((x) => v[x] !== undefined).sort().map((x) => [x, loose(v[x])])); const I = ids(v); return I ? [...I].sort(([a], [b]) => (typeof a + a < typeof b + b ? -1 : 1)).map(([, x]) => loose(x)) : v.map(loose); };
export const keysSorted = (v) => { const k = kind(v); return !k ? v : k === 2 ? v.map(keysSorted) : Object.fromEntries(Object.keys(v).sort().map((x) => [x, keysSorted(v[x])])); };
