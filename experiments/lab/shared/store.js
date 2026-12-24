// The smallest store: a deep Proxy with write traps only. Any write draws every view again, once.
// A view whose root left the page is dropped at the next write.
const seen = new WeakMap(), views = new Map();
let queued;
const flush = () => { queued = 0; for (const [fn, root] of views) root.isConnected ? fn() : views.delete(fn); };
const dirty = () => { queued ||= queueMicrotask(flush) || 1; };
const wrap = (o) => {
  if (!o || typeof o !== "object") return o;
  let p = seen.get(o);
  if (!p) seen.set(o, p = new Proxy(o, traps)), seen.set(p, p);
  return p;
};
const traps = {
  get: (o, k) => wrap(o[k]),
  set: (o, k, v) => { o[k] = v; dirty(); return true; },
  deleteProperty: (o, k) => { dirty(); return delete o[k]; },
};
export const store = wrap;
export const view = (root, fn) => { views.set(fn, root); fn(); };
