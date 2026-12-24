import { html as tag, draw } from "../../parts/mini.js";
const views = new Set(), roots = []; // roots: { _o: state, _c: its copy }
let q, busy, changed;
const list = Array.isArray, isObj = (o) => o && typeof o === "object";
/** Returns `c` made equal to `o`, and sets `changed` when it was not. */
const same = (o, c) => {
  if (!isObj(o)) { Object.is(o, c) || (changed = 1); return o; }
  if (!isObj(c) || list(o) !== list(c)) { changed = 1; c = list(o) ? [] : {}; }
  if (list(o)) {
    if (o.length !== c.length) changed = 1, c.length = o.length;
    for (let i = 0; i < o.length; i++) c[i] = same(o[i], c[i]);
  } else {
    for (const k in o) k in c || (changed = 1), c[k] = same(o[k], c[k]);
    for (const k in c) k in o || (changed = 1, delete c[k]);
  }
  return c;
};
const check = () => {
  q = changed = 0;
  for (const r of roots) r._c = same(r._o, r._c);
  busy = 1; try { if (changed) for (const f of views) f(); } finally { busy = 0; }
};
const wake = () => { busy || (q ||= Promise.resolve().then(check)); };
// Nobody can see an `await`. So the first step from the outside, reading a key of the store itself, plans the comparison.
const store = (_o) => { roots.push({ _o, _c: structuredClone(_o) }); return new Proxy(_o, { get: (t, k) => (wake(), t[k]), set: (t, k, v) => { t[k] = v; wake(); return true; } }); };
const html = (s, ...v) => tag(s, ...v.map((f) => typeof f === "function" ? (e) => { try { const r = f(e); r?.then?.(wake, wake); return r; } finally { wake(); } } : f));
const mount = (root, render) => { const f = () => { root.isConnected ? draw(root, render()) : views.delete(f); }; views.add(f); busy = 1; f(); busy = 0; };
export { store, html, mount, same };
