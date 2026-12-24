import { html, draw } from "../../parts/mini.js";
const views = new Set(), seen = new WeakMap(); // object or proxy -> proxy
let q;
const wake = () => { q ||= Promise.resolve().then(() => { q = 0; for (const f of views) f(); }); return true; };
// No get trap: the tree itself holds the proxies, so a read is a plain read behind a trapless Proxy.
const trap = { set: (t, k, v) => ((t[k] = store(v)), wake()), deleteProperty: (t, k) => (delete t[k], wake()) };
const store = (o) => {
  if (!o || typeof o !== "object") return o;
  let p = seen.get(o);
  if (!p) { seen.set(o, (p = new Proxy(o, trap))); seen.set(p, p); for (const k in o) o[k] = store(o[k]); }
  return p;
};
const mount = (root, render) => { const f = () => root.isConnected ? draw(root, render()) : views.delete(f); views.add(f); f(); };
export { store, html, mount };
