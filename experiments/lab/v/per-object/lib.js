import { html, draw } from "../../parts/mini.js";
const nodes = new WeakMap(), real = new WeakMap(), dirty = new Set(); // nodes: object -> { _p: proxy, _s: views that read it }
let now;
const flush = () => { const l = [...dirty]; dirty.clear(); for (const f of l) f(); };
const wake = (t) => { for (const f of nodes.get(t)._s) { dirty.size || Promise.resolve().then(flush); dirty.add(f); } return true; };
const note = (t) => { if (now) { const { _s } = nodes.get(t); _s.add(now); now._d.add(_s); } };
const trap = {
  get(t, k) { note(t); return store(t[k]); },
  has(t, k) { note(t); return k in t; },
  ownKeys(t) { note(t); return Reflect.ownKeys(t); },
  // `length` is already the new one when push() sets it.
  set(t, k, v) { v = real.get(v) || v; return (Object.is(t[k], v) && k in t && k !== "length") || ((t[k] = v), wake(t)); },
  deleteProperty: (t, k) => (delete t[k], wake(t)),
};
const store = (o) => {
  if (!o || typeof o !== "object" || real.has(o)) return o;
  let n = nodes.get(o);
  if (!n) { nodes.set(o, (n = { _p: new Proxy(o, trap), _s: new Set() })); real.set(n._p, o); }
  return n._p;
};
const watch = (fn) => {
  const f = () => { for (const s of f._d) s.delete(f); f._d.clear(); const old = now; now = f; try { fn(); } finally { now = old; } };
  f._d = new Set(); f();
};
const mount = (root, render) => watch(() => draw(root, render()));
export { store, html, mount, watch };
