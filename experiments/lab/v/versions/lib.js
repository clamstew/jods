import { html, draw } from "../../parts/mini.js";
const views = new Set(), nodes = new WeakMap(), real = new WeakMap(); // nodes: object -> { _p: proxy, _v: version }
let q, now; // now: Map node -> version of the view that draws
const bump = (t) => {
  nodes.get(t)._v++;
  q ||= Promise.resolve().then(() => { q = 0; for (const f of views) if (!f._on()) views.delete(f); else for (const [n, v] of f._d) if (n._v !== v) { f(); break; } });
  return true;
};
const note = (t) => { const n = nodes.get(t); if (now && !now.has(n)) now.set(n, n._v); };
const trap = {
  get(t, k) { note(t); return store(t[k]); },
  has(t, k) { note(t); return k in t; },
  ownKeys(t) { note(t); return Reflect.ownKeys(t); },
  set(t, k, v) { v = real.get(v) || v; return (Object.is(t[k], v) && k in t && k !== "length") || ((t[k] = v), bump(t)); },
  deleteProperty: (t, k) => (delete t[k], bump(t)),
};
const store = (o) => {
  if (!o || typeof o !== "object" || real.has(o)) return o;
  let n = nodes.get(o);
  if (!n) { nodes.set(o, (n = { _p: new Proxy(o, trap), _v: 0 })); real.set(n._p, o); }
  return n._p;
};
/** Runs `fn` now, and again when an object it read has another version. */
const watch = (fn, _on = () => true) => {
  const f = () => { const old = now; now = f._d = new Map(); try { fn(); } finally { now = old; } };
  f._on = _on; views.add(f); f();
};
const mount = (root, render) => watch(() => draw(root, render()), () => root.isConnected);
export { store, html, mount, watch };
