import { html as tag, draw } from "../../parts/mini.js";
const views = new Set(), seen = new WeakMap(), real = new WeakMap();
let q;
const wake = () => { q ||= Promise.resolve().then(() => { q = 0; for (const f of views) f(); }); return true; };
const trap = {
  get: (t, k) => store(t[k]),
  set: (t, k, v) => ((t[k] = real.get(v) || v), wake()),
  deleteProperty: (t, k) => (delete t[k], wake()),
};
/** The writable side. `store(row)` also turns a plain row from a view back into its live one. */
const store = (o) => {
  if (!o || typeof o !== "object" || real.has(o)) return o;
  let p = seen.get(o);
  if (!p) { seen.set(o, (p = new Proxy(o, trap))); real.set(p, o); }
  return p;
};
// A handler closes over plain rows. Nothing sees its writes, so every handler redraws, and again when its promise ends.
const html = (s, ...v) => tag(s, ...v.map((f) => typeof f === "function" ? (e) => { try { const r = f(e); r?.then?.(wake, wake); return r; } finally { wake(); } } : f));
const mount = (root, render, s) => { const f = () => root.isConnected ? draw(root, render(real.get(s))) : views.delete(f); views.add(f); f(); };
export { store, html, mount };
