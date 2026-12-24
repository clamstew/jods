// A store without subscriptions. While something draws, each read is written down with its value:
// [object, key, value, ...]. After a write, a drawing is out of date when a value it read is different now.
import { render } from "./html.js";
const RAW = Symbol(), KEYS = Symbol();
const proxies = new WeakMap(), shapes = new WeakMap(), views = new Set();
let log, node, queued;
const raw = (v) => (v && v[RAW]) || v;
const wrap = (v) => {
  if (typeof v !== "object" || !v) return v;
  let p = proxies.get(v);
  if (!p) {
    const proto = Object.getPrototypeOf(v), list = Array.isArray(v);
    // Dates, nodes and classes stay as they are, and so does what is wrapped already.
    if (v[RAW] || (!list && proto && proto !== Object.prototype)) return v;
    proxies.set(v, (p = new Proxy(v, list ? lists : objects)));
  }
  return p;
};
const touch = () => { queued ||= queueMicrotask(flush) || 1; };
const flush = () => { queued = 0; views.forEach(check); };
const shape = (o) => shapes.set(o, (shapes.get(o) || 0) + 1);

const objects = {
  get(o, k, me) {
    if (k === RAW) return o;
    const v = o[k];
    if (typeof k === "symbol") return v;
    if (log) {
      // A getter that makes an object: what it reads is written down instead.
      if (v === undefined || typeof v === "object") {
        const get = Object.getOwnPropertyDescriptor(o, k)?.get;
        if (get) return get.call(me);
      }
      log.push(o, k, v);
    }
    return typeof v === "object" ? wrap(v) : v;
  },
  set(o, k, v) {
    v = raw(v);
    const has = k in o;
    if (!has) shape(o);
    else if (Object.is(o[k], v)) return true;
    o[k] = v;
    touch();
    return true;
  },
  deleteProperty(o, k) {
    if (k in o) delete o[k], shape(o), touch();
    return true;
  },
  has: (o, k) => (log?.push(o, KEYS, shapes.get(o)), k in o),
  ownKeys: (o) => (log?.push(o, KEYS, shapes.get(o)), Reflect.ownKeys(o)),
};

const methods = {};
for (const k of ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"])
  methods[k] = function (...args) {
    const out = [][k].apply(this[RAW], args.map(raw));
    touch();
    return out === this[RAW] ? this : Array.isArray(out) ? out.map(wrap) : wrap(out);
  };
for (const k of ["includes", "indexOf", "lastIndexOf"])
  methods[k] = function (v, ...from) { return [...this].map(raw)[k](raw(v), ...from); };
// Lists made from a store's list (filter, slice, ...) keep a `map` that remembers what each row read.
class List extends Array {
  map(fn) { return rows(this, fn); }
}
const drawing = { __proto__: methods, map: List.prototype.map, constructor: List };
const lists = {
  ...objects,
  get(o, k) {
    if (k === RAW) return o;
    const v = o[k];
    if (typeof v === "function") return (log ? drawing : methods)[k] || v;
    if (log && typeof k !== "symbol") log.push(o, k, v);
    return typeof v === "object" ? wrap(v) : v;
  },
};

// A drawing is { l: its log, g: its lists of rows, r: draw again }.
/** Runs `fn` and writes down on `to` what it reads. */
const record = (to, fn) => {
  const before = [log, node];
  log = to.l = [];
  node = to;
  to.g = [];
  try {
    return fn();
  } finally {
    [log, node] = before;
  }
};
const rows = (list, fn) => {
  if (!node) return [].map.call(list, fn);
  const out = [], group = (out.g = { d: [] }), n = list.length;
  for (let i = 0; i < n; i++) {
    const item = list[i], draw = () => fn(item, i, list), row = { r() { out[i] = record(row, draw); group.p(i); } };
    out[i] = record(row, draw);
    group.d.push(row);
  }
  node.g.push(group);
  return out;
};
const changed = (l) => {
  for (let i = 0; i < l.length; i += 3) {
    const o = l[i], k = l[i + 1];
    if ((k === KEYS ? shapes.get(o) : o[k]) !== l[i + 2]) return true;
  }
};
// Rows whose list did not go into the page as it is count as read by what is around them.
const stale = (d) => changed(d.l) || d.g.some((group) => !group.p && group.d.some(stale));
const check = (d) => {
  if (stale(d)) d.r();
  else for (const group of d.g) group.d.forEach(check);
};
export const mount = (root, fn) => {
  const view = { r: () => render(record(view, fn), root) };
  views.add(view);
  view.r();
  return () => views.delete(view);
};
export { wrap as store };
