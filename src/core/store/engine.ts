// @ts-nocheck
// The whole store. Every read is written down as [source, key, value]. After a write, whoever read from that
// object compares, and runs again if a value is different now.
import { checkStoreStateSerializable } from "./serializable";
import { COMPUTED_SYMBOL } from "../computed-value";

const NODE = Symbol.for("jods.n"), KEYS = Symbol(), ALL = Symbol();
const isPlain = (v, p = Object.getPrototypeOf(v)) => Array.isArray(v) || !p || p === Object.prototype;
export const raw = (v) => (typeof v === "object" && v && v[NODE]?.o) || v;

export let cur;
let gen = 0, hold = 0, running;
const queue = new Set();

/** Runs `fn` and writes down on `w` what it reads. Without `w` nothing is written down. */
export const watch = (w, fn) => {
  const before = cur, old = w?.l;
  cur = w || null;
  if (w) (w.l = []), (w.g = gen);
  let ok;
  try {
    const out = fn();
    ok = 1;
    return out;
  } finally {
    cur = before;
    if (w) {
      if (!ok && old) again(old, w.l);
      relink(w, old || []);
    }
  }
};
/** What `old` read, with the values of now. */
const again = (old, to) => {
  for (let i = 0; i < old.length; i += 3) to.push(old[i], old[i + 1], peek(old[i], old[i + 1]));
};
/** `from` wakes `w`. A computed value listens to what it read only while someone listens to it, so nothing keeps it alive. */
const on = (from, w) => {
  if (from.w.has(w)) return;
  from.w.add(w);
  if (from.fn && from.w.size < 2) (from.z = gen), each(from.l, (f) => on(f, from));
};
const off = (from, w) => from.w.delete(w) && from.fn && !from.w.size && each(from.l, (f) => off(f, from));
const each = (log, fn) => {
  for (let i = 0; i < log.length; i += 3) if (log[i] !== log[i - 3]) fn(log[i]);
};
const relink = (w, old) => {
  if (w.on) each(w.l, (f) => ((f.m = w.l), on(f, w)));
  each(old, (f) => f.m !== w.l && off(f, w));
};
export const stop = (w) => {
  w.on = 0;
  each(w.l, (f) => off(f, w));
};
/** The value of now. One that throws is different each time, so its readers run and see the error themselves. */
const peek = (n, k) => {
  try {
    return n.v(k);
  } catch (e) {
    return e;
  }
};
/** Is a value that `w` read different now? */
export const changed = (w) => {
  const { l } = w, at = gen;
  // An object that was not written since `w` looked last has the same values. A computed value (without t) is asked.
  for (let i = 0; i < l.length; i += 3) if (!(l[i].t <= w.g) && !Object.is(peek(l[i], l[i + 1]), l[i + 2])) return true;
  w.g = at;
};
export const flush = () => {
  if (hold || running || !queue.size) return;
  let error, failed;
  const runs = new Map(), more = (w) => w.on && changed(w) && (runs.set(w, (runs.get(w) || 0) + 1), runs.get(w) < 100 || console.error("[jods] A subscriber changes what it reads. Stopped after 100 times."));
  running = new Set();
  for (const w of queue) {
    queue.delete(w);
    if (more(w))
      try {
        // One that changes what it read runs again before the others hear of it.
        do w.f();
        while (more(w));
        queue.delete(w);
      } catch (e) {
        failed ||= ((error = e), 1);
      }
  }
  for (const s of running) for (const w of s.w) w.p = now(s);
  running = 0;
  if (failed) throw error;
};
/** What was written during a batch. Its readers hear of it once, at the end. */
const dirty = new Set();
const wake = (n) => {
  n.t = n.s.t = ++gen;
  n.s.n++;
  hold ? dirty.add(n).add(n.s) : news([n, n.s]);
};
const news = (from) => {
  const now = []; // elements: they look at once, but not before all computed values know
  for (const n of from) dirty.delete(n), tell(n, now);
  // To look can take long after many reads or for a computed value (y). Then the element looks once, when it is about to draw.
  for (const w of now) w.t || ((w.y === gen || w.l.length > 99 || changed(w)) && w.f());
  flush();
};
const tell = (from, now, y) => {
  for (const w of from.w)
    // z: when a computed value heard of a write
    if (w.fn) w.z !== gen && ((w.z = gen), tell(w, now, 1));
    else w.on ? (w.a ? (y && (w.y = gen), now.push(w)) : queue.add(w)) : from.w.delete(w);
};
export const isOpen = () => hold > 0;
export const open = () => hold++;
export const close = () => {
  if (hold) --hold;
  hold || (dirty.size ? news(dirty) : flush());
};
export const batch = (fn) => {
  hold++;
  try {
    return fn();
  } finally {
    close();
  }
};

/** The same key twice in a row counts once. Of a long list, one note is enough: when it was written last. */
const read = (n, k, v) => {
  const { l } = cur;
  if (n.l !== l) (n.l = l), (n.c = Array.isArray(n.o) ? 0 : NaN);
  else if (n.j === k || n.c < 0) return;
  n.j = k;
  if (++n.c > 9) (n.c = -1), l.push(n, ALL, n.t);
  else l.push(n, k, v);
};

/** What one object of one store needs. It is also the handler of its proxy. */
class Node {
  constructor(o, s) {
    this.o = o;
    this.s = s;
    this.w = new Set(); // w: who read from it
    this.t = gen; // t: when it was written last
    this.k = 0; // k: changes with the list of keys
    this.x = new Proxy(o, this);
  }
  v(k) {
    return k === KEYS ? this.k : k === ALL ? this.t : raw(Reflect.get(this.o, k, this.x));
  }
  get(o, k, me) {
    if (k === NODE) return this;
    if (this.s.x === this && k in api && !(k in o)) return (...args) => api[k](this.s, ...args);
    const v = raw(Reflect.get(o, k, me));
    if (typeof v === "function") {
      // While an element draws, map() can make rows that are drawn alone later, also after filter().
      if (cur?.m && Array.isArray(o) && (k === "map" || k === "constructor")) return k === "map" ? cur.m : cur.m.list;
      if (v[COMPUTED_SYMBOL]) return cur?.l.push(this, k, v), v.call(this.s.x.x);
      if (Array.isArray(o) && mutators.includes(k))
        return (...args) => {
          args = args.map(raw);
          if (process.env.NODE_ENV !== "production") args.forEach((a, i) => (k === "splice" && i < 2) || typeof a === "function" || checkStoreStateSerializable(a, "state[]"));
          this.s.r?.(o);
          const out = v.apply(o, args);
          this.k++;
          wake(this);
          return out === o ? this.x : out;
        };
      return v;
    }
    if (typeof k === "symbol") return v;
    if (cur) read(this, k, v);
    return typeof v === "object" && v ? this.s.wrap(v) : v;
  }
  set(o, k, v) {
    v = raw(v);
    if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(v, String(k));
    const old = Object.getOwnPropertyDescriptor(o, k), size = o.length;
    const c = old?.value; // a computed value is read-only, unless it has a setter
    if (c?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) return !!c.set && (c.set.call(this.x, v), true);
    if (old && !old.get && Object.is(old.value, v)) return true;
    this.s.r?.(o); // r: someone keeps a record, see jods/record
    if (!Reflect.set(o, k, v)) return false;
    if (!old || o.length !== size) this.k++;
    wake(this);
    return true;
  }
  deleteProperty(o, k) {
    const had = Object.hasOwn(o, k);
    if (had) this.s.r?.(o);
    if (!Reflect.deleteProperty(o, k)) return false;
    if (had) this.k++, wake(this);
    return true;
  }
  keys() {
    const l = cur?.l;
    if (l && l.k !== this) l.push((l.k = this), KEYS, this.k);
  }
  has(o, k) {
    return this.keys(), k in o;
  }
  getOwnPropertyDescriptor(o, k) {
    return this.keys(), Reflect.getOwnPropertyDescriptor(o, k);
  }
  ownKeys(o) {
    return this.keys(), Reflect.ownKeys(o);
  }
}
const mutators = ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"];

/** The state as subscribers get it: the values of computed keys, the objects themselves. */
const state = (s) => watch(0, () => {
  const { o, x } = s.x, out = { ...o };
  for (const k in out) if (out[k]?.[COMPUTED_SYMBOL]) try { out[k] = x[k]; } catch {}
  return out;
});
const now = (s) => (s.g !== gen && ((s.g = gen), (s.now = state(s))), s.now);

const api = {
  getState: (s) => (cur?.l.push(s, 0, s.n), { ...s.x.o }),
  toJSON: (s) => api.getState(s),
  setState(s, partial) {
    const { o, x } = s.x, prevState = { ...o }, changedKeys = new Set();
    batch(() => {
      for (const [k, v] of Object.entries(partial || {})) {
        const old = o[k];
        if (old?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) {
          if (process.env.NODE_ENV !== "production") console.warn(`[jods] setState ignored read-only computed key "${k}"`);
        } else if (!(k in o) || !Object.is(old, raw(v))) changedKeys.add(k), (x[k] = v);
      }
    });
    return changedKeys.size ? { changedKeys, prevState, currentState: { ...o } } : null;
  },
  subscribe(s, fn, options) {
    const w = { on: 1, l: [], p: now(s), f() {
      const old = w.l, is = now(s), was = w.p, { n } = s;
      w.p = is;
      running && running.add(s);
      watch(w, () => {
        fn(is, was);
        // It read nothing: it wants to know about everything.
        if (!w.l.length) old.length ? again(old, w.l) : w.l.push(s, 0, n);
        // It takes the state, and read no key of this store itself.
        else if (fn.length && w.l.every((from, i) => i % 3 || from.s !== s)) w.l.push(s, 0, n);
      });
    } };
    if (options?.skipInitialCall) watch(w, () => w.l.push(s, 0, s.n));
    else
      try {
        w.f();
      } catch (e) {
        stop(w);
        throw e;
      }
    return () => stop(w);
  },
};

export function createStore(initial) {
  if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(initial);
  const nodes = new WeakMap(), s = { w: new Set(), n: 0, t: gen, v: () => s.n, wrap(o) {
    if (!isPlain(o)) return o;
    let n = nodes.get(o);
    if (!n) nodes.set(o, (n = new Node(o, s)));
    return n.x;
  } };
  s.x = new Node(Object.defineProperties({}, Object.getOwnPropertyDescriptors(initial)), s);
  return s.x.x;
}

/** A value made from others. It runs again only when it is read and something it read is different. */
export function computed(fn) {
  const c = function (inst) {
    const me = this !== undefined && this !== globalThis ? this : inst || c.me;
    if (c.on) return c.r; // on: it is running, and reads itself
    c.me = me;
    try {
      return c.v();
    } finally {
      cur?.l.push(c, 0, c.r);
    }
  };
  c.fn = fn;
  c.l = [];
  c.w = new Set();
  c.by = c;
  c.v = () => {
    if (c.by !== c.me || (c.q !== gen && !(c.w.size && c.z <= c.q && !dirty.size) && changed(c))) {
      const old = c.l;
      c.by = c.me;
      c.on = 1;
      c.e = 0;
      // e: it threw, and c.r is the error. Who reads it gets the same error until something changes.
      const w = { l: [] };
      try { c.r = watch(w, () => fn.call(c.me)); } catch (e) { (c.r = e), (c.e = 1); }
      c.l = w.l;
      c.g = w.g;
      if (c.w.size) relink(c, old);
      c.on = 0;
    }
    c.q = gen;
    if (c.e) throw c.r;
    return c.r;
  };
  Object.defineProperty(c, COMPUTED_SYMBOL, { value: true });
  return c;
}
