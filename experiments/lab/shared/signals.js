// A small tracking store for templates whose holes update alone: subscribers per object and key.
const seen = new WeakMap(), subs = new WeakMap(), queue = new Set();
let current, ids = 0, queued, low;
const track = (o, k) => {
  if (!current?._f) return;
  let m = subs.get(o); if (!m) subs.set(o, m = new Map());
  let d = m.get(k); if (!d) m.set(k, d = new Set());
  d.add(current); current._d.add(d);
};
const trigger = (o, k) => {
  const d = subs.get(o)?.get(k);
  if (d?.size) { d.forEach((e) => { queue.add(e); if (e._id < low) low = e._id; }); queued ||= queueMicrotask(flush) || 1; }
};
const flush = () => {
  queued = 0;
  // Older effects first: a parent runs (and stops its children) before its children do.
  // A run may wake an older one (a list whose filter just ran): then sort again, or a removed row still draws once.
  while (queue.size) {
    low = 1 / 0;
    for (const e of [...queue].sort((a, b) => a._id - b._id)) { if (low < e._id) break; if (queue.delete(e)) run(e); }
  }
};
const wrap = (o) => {
  if (!o || typeof o !== "object" || o.nodeType) return o;
  let p = seen.get(o);
  if (!p) seen.set(o, p = new Proxy(o, traps)), seen.set(p, p);
  return p;
};
const traps = {
  get: (o, k) => (track(o, k), wrap(o[k])),
  has: (o, k) => (track(o, k), k in o),
  ownKeys: (o) => (track(o, "$keys"), Reflect.ownKeys(o)),
  set: (o, k, v) => {
    const was = wrap(o[k]), had = k in o, length = o.length;
    o[k] = v;
    if (was !== wrap(v) || k === "length") trigger(o, k);
    if (!had) trigger(o, "$keys");
    if (Array.isArray(o) && length !== o.length) trigger(o, "length");
    return true;
  },
  deleteProperty: (o, k) => { const ok = delete o[k]; trigger(o, k); trigger(o, "$keys"); return ok; },
};
const clean = (e) => { queue.delete(e); e._c.forEach((f) => f()); e._c = []; e._d.forEach((d) => d.delete(e)); e._d.clear(); };
const within = (e, fn) => { const last = current; current = e; try { return fn(); } finally { current = last; } };
const run = (e) => { clean(e); within(e, e._f); };
export const store = wrap;
export const cleanup = (fn) => current?._c.push(fn);
export const effect = (_f) => { const e = { _f, _d: new Set(), _c: [], _id: ++ids }; cleanup(() => clean(e)); run(e); };
/** Runs `fn` once, untracked; returns its result and a function that stops the effects made in it. */
export const scope = (fn) => { const e = { _d: new Set(), _c: [] }; return [within(e, fn), () => clean(e)]; };
export const computed = (fn) => { const c = wrap({}); effect(() => { c.v = fn(); }); return () => c.v; };
