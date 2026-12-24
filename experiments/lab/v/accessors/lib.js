import { html, draw } from "../../parts/mini.js";
const S = Symbol(); // S: the raw backing data of a reactive object or array
let q, now;
const wake = (d) => { q ||= Promise.resolve().then(() => { q = 0; for (const f of dirty) dirty.delete(f), f(); }); for (const f of d) dirty.add(f); };
const dirty = new Set();
const note = (d) => { now && d.add(now); };
// An empty list has no index to read and `length` cannot be watched, so reading the list itself counts (as Vue 2 did).
const out = (v) => { v?.[S]?._d && note(v[S]._d); return v; };
// One getter per index, on a shared prototype: the arrays themselves are all holes.
const proto = Object.create(Array.prototype);
let cap = 0;
const grow = (n) => {
  for (; cap <= n; cap++) { const i = cap; Object.defineProperty(proto, i, {
    get() { const s = this[S]; if (s) { note(s._d); return out(s._a[i]); } },
    set(v) { const s = this[S]; s._a[i] = store(v); this.length < i + 1 && (this.length = i + 1); grow(i + 1); wake(s._d); },
  }); }
};
for (const m of ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"])
  proto[m] = function (...a) {
    const s = this[S], r = s._a[m](...a.map(store));
    grow((this.length = s._a.length) + 1); wake(s._d);
    return r === s._a ? this : r;
  };
const store = (o) => {
  if (!o || typeof o !== "object" || o[S]) return o;
  const _d = new Set();
  if (Array.isArray(o)) {
    const _a = o.map(store);
    o.length = 0; Object.setPrototypeOf(o, proto); grow((o.length = _a.length) + 1);
    return Object.defineProperty(o, S, { value: { _a, _d } });
  }
  for (const k of Object.keys(o)) {
    let v = store(o[k]); const d = new Set();
    Object.defineProperty(o, k, { get: () => (note(d), out(v)), set(x) { x = store(x); if (x !== v) { v = x; wake(d); } } });
  }
  // Sealed: a new key or a delete throws in a module, so it is loud.
  return Object.seal(Object.defineProperty(o, S, { value: 1 }));
};
const watch = (fn) => { const f = () => { const old = now; now = f; try { fn(); } finally { now = old; } }; f(); };
const mount = (root, render) => watch(() => draw(root, render()));
export { store, html, mount, watch };
