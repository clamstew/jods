import { html, draw } from "../../parts/mini.js";
const views = new Set(), frozen = Object.isFrozen, isObj = (o) => o && typeof o === "object";
let q;
// A draft is a shallow copy behind a Proxy with only a get trap: a write goes straight into the copy.
const drafts = new WeakMap(); // draft -> { _b: the frozen base, _t: the copy }
const draft = (b, seen) => {
  let p = seen.get(b);
  if (!p) {
    const _t = Array.isArray(b) ? [...b] : { ...b };
    seen.set(b, (p = new Proxy(_t, { get(t, k) { const v = t[k]; return isObj(v) && !drafts.has(v) && frozen(v) ? (t[k] = draft(v, seen)) : v; } })));
    drafts.set(p, { _b: b, _t });
  }
  return p;
};
/** Drafts become frozen objects again: the base itself when nothing under it changed. */
const finish = (v) => {
  if (!isObj(v)) return v;
  const d = drafts.get(v);
  if (d ? d._r : frozen(v)) return d ? d._r : v;
  const t = d ? d._t : v, b = d && d._b, keys = Object.keys(t);
  let diff = !d || keys.length !== Object.keys(b).length || t.length !== b.length;
  for (const k of keys) { const x = t[k], y = finish(x); if (y !== x) t[k] = y; if (d && (y !== b[k] || !(k in b))) diff = 1; }
  const r = diff ? Object.freeze(t) : b;
  if (d) d._r = r;
  return r;
};
const store = (o) => ({ _s: finish(o) });
/** `fn` gets a draft of the state. The page follows in a microtask. */
const change = (box, fn) => {
  const d = draft(box._s, new Map()); fn(d);
  const next = finish(d);
  if (next !== box._s) { box._s = next; q ||= Promise.resolve().then(() => { q = 0; for (const f of views) f(); }); }
};
const kept = new WeakMap();
/** The template of the last draw when `item` and `deps` are the same: the row is skipped. One use per item. */
const keep = (item, deps, fn) => {
  const o = kept.get(item);
  if (o && o._d.every((x, i) => x === deps[i])) return o._x;
  const x = fn(); kept.set(item, { _d: deps, _x: x }); return x;
};
const mount = (root, render, box) => { const f = () => root.isConnected ? draw(root, render(box._s)) : views.delete(f); views.add(f); f(); };
export { store, html, mount, change, keep };
