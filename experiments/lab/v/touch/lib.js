import { html as tag, draw } from "../../parts/mini.js";
// Idea 5 without the copy: the page's own comparison is the dirty check. Only the root is a Proxy; everything under it is plain.
const views = new Set();
let q, busy;
const flush = () => { busy = 1; try { for (const f of views) f(); } finally { q = busy = 0; } };
const wake = () => { busy || (q ||= Promise.resolve().then(flush)); };
const store = (o) => new Proxy(o, { get: (t, k) => (wake(), t[k]), set: (t, k, v) => { t[k] = v; wake(); return true; } });
const html = (s, ...v) => tag(s, ...v.map((f) => typeof f === "function" ? (e) => { try { const r = f(e); r?.then?.(wake, wake); return r; } finally { wake(); } } : f));
const mount = (root, render) => { const f = () => root.isConnected ? draw(root, render()) : views.delete(f); views.add(f); busy = 1; f(); busy = 0; };
export { store, html, mount };
