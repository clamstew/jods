import { html, draw } from "../../parts/mini.js";
const views = new Set(), seen = new WeakMap(), real = new WeakMap(); // seen: object -> proxy, real: proxy -> object
let q;
const wake = () => { q ||= Promise.resolve().then(() => { q = 0; for (const f of views) f(); }); return true; };
const trap = {
  get: (t, k) => store(t[k]),
  set: (t, k, v) => ((t[k] = real.get(v) || v), wake()),
  deleteProperty: (t, k) => (delete t[k], wake()),
};
const store = (o) => {
  if (!o || typeof o !== "object" || real.has(o)) return o;
  let p = seen.get(o);
  if (!p) { seen.set(o, (p = new Proxy(o, trap))); real.set(p, o); }
  return p;
};
const mount = (root, render) => { const f = () => root.isConnected ? draw(root, render()) : views.delete(f); views.add(f); f(); };
export { store, html, mount };
