import { html, draw } from "../../parts/mini.js";
const views = new Set(), seen = new WeakMap(), real = new WeakMap();
let q, depth = 0;
const wake = () => { q ||= Promise.resolve().then(() => { q = 0; for (const f of views) f(); }); };
const guard = (t) => { if (!depth) throw new Error("State changes only inside a method of its class"); };
const trap = {
  get(t, k, p) {
    const v = Reflect.get(t, k, p);
    // Only the methods of a class of yours are writers, not those of Array or Object.
    return typeof v !== "function" ? wrap(v) : Array.isArray(t) || k === "constructor" || v === Object.prototype[k] ? v : (...a) => { depth++; try { return v.apply(p, a); } finally { --depth || wake(); } };
  },
  set(t, k, v) { guard(); t[k] = real.get(v) || v; return true; },
  deleteProperty(t, k) { guard(); return delete t[k]; },
};
const wrap = (o) => {
  if (!o || typeof o !== "object" || real.has(o)) return o;
  let p = seen.get(o);
  if (!p) { seen.set(o, (p = new Proxy(o, trap))); real.set(p, o); }
  return p;
};
const mount = (root, render) => { const f = () => root.isConnected ? draw(root, render()) : views.delete(f); views.add(f); f(); };
export { wrap as store, html, mount };
