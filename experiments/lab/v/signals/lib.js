import { html, draw } from "../../parts/mini.js";
// Push-pull core. A node: _v value, _f function (computed or view), _in what it read, _out who reads it, _s 0 clean, 1 maybe, 2 stale.
let now, q = [];
const node = (_f, _v) => ({ _f, _v, _in: new Set(), _out: new Set(), _s: 2 });
const read = (n) => { if (now) now._in.add(n), n._out.add(now); if (n._f) settle(n); return n._v; };
const push = (n, s) => { for (const o of n._out) { const was = o._s; if (was < s) o._s = s; if (!was) o._w ? q.push(o) > 1 || Promise.resolve().then(flush) : push(o, 1); } };
const write = (n, v) => { if (!Object.is(n._v, v)) { n._v = v; push(n, 2); } };
const settle = (n) => {
  if (n._s === 1) for (const i of n._in) { if (i._f) settle(i); if (n._s > 1) break; } // a changed input marks us stale
  if (n._s > 1) {
    for (const i of n._in) i._out.delete(n);
    n._in.clear(); n._s = 0;
    const old = now; now = n;
    let v; try { v = n._f(); } finally { now = old; }
    if (!Object.is(v, n._v)) { n._v = v; for (const o of n._out) o._s = 2; }
  }
  n._s = 0;
};
const flush = () => { const l = q; q = []; for (const n of l) settle(n); };
const watch = (fn) => { const n = node(fn); n._w = 1; settle(n); };
/** `computed(fn)` returns a reader. A view that read it draws again only when its value is another one. */
const computed = (fn) => { const n = node(fn); return () => read(n); };

const seen = new WeakMap(), real = new WeakMap(), KEYS = Symbol();
const sig = (m, k, v) => { let n = m.get(k); if (!n) m.set(k, (n = node(0, v))); return n; };
const make = (o) => {
  const m = new Map(); let keys = 0;
  const after = (t, k, had) => { const n = m.get(k); n && write(n, t[k]); if (had !== k in t && m.has(KEYS)) write(m.get(KEYS), ++keys); };
  return new Proxy(o, {
    get: (t, k) => { const v = t[k]; if (now && typeof v !== "function") read(sig(m, k, v)); return store(v); },
    has: (t, k) => { now && read(sig(m, KEYS, keys)); return k in t; },
    ownKeys: (t) => { now && read(sig(m, KEYS, keys)); return Reflect.ownKeys(t); },
    set(t, k, v) { const had = k in t, n = t.length; t[k] = real.get(v) || v; after(t, k, had); if (t.length !== n) after(t, "length", true); return true; },
    deleteProperty(t, k) { const had = k in t; delete t[k]; after(t, k, had); return true; },
  });
};
const store = (o) => {
  if (!o || typeof o !== "object" || real.has(o)) return o;
  let p = seen.get(o);
  if (!p) { seen.set(o, (p = make(o))); real.set(p, o); }
  return p;
};
const mount = (root, render) => watch(() => { draw(root, render()); });
export { store, html, mount, watch, computed, read, node };
