// @ts-nocheck
// The whole store. Every read is written down as [source, key, value]. After a write, whoever read from that
// object compares, and runs again if a value is different now.
import { checkStoreStateSerializable } from "./serializable";
import { COMPUTED_SYMBOL } from "../computed-value";

const NODE = Symbol.for("jods.n"), KEYS = Symbol(), ALL = Symbol(), MOVED = Symbol();
const isPlain = (v, p = Object.getPrototypeOf(v)) => Array.isArray(v) || !p || p === Object.prototype;
/** The store itself, when `v` is one. */
export const storeOf = (v) => {
  const n = typeof v === "object" && v ? v[NODE] : 0;
  return n && n.s.x === n ? n.s : undefined;
};
/** The object behind a proxy. A store inside a store stays one: it tells its own readers. */
export const raw = (v) => {
  const n = typeof v === "object" && v ? v[NODE] : 0;
  return n && n.s.x !== n ? n.o : v;
};
/** The object behind a proxy, of a store too. */
export const bare = (v) => (typeof v === "object" && v && v[NODE]?.o) || v;
/** What `fn` reads is nobody's dependency. */
export const untracked = (fn) => watch(0, fn);

/**
 * What all copies of this version on one page have in common, for example one by `import` and one by `require`:
 * cur: who reads now. gen: counts all writes. running: stores whose subscribers run. batches: the open ones.
 * dirty: what was written in them, store -> object -> keys. copies, round: for jods/json.
 */
export const G = (globalThis[Symbol.for("jods.5")] ||= { cur: undefined, gen: 0, running: 0, batches: [], dirty: new Map(), copies: undefined, round: 0 });
const { batches, dirty } = G;
/** jods/json: the last copy of each object. A write marks it as old. */
export const copiesOf = () => (G.copies ||= new WeakMap());

/** Runs `fn` and writes down on `w` what it reads. Without `w` nothing is written down. */
export const watch = (w, fn) => {
  const before = G.cur, old = w?.l;
  G.cur = w || null;
  if (w) (w.l = []), (w.g = G.gen), (w.c = 0);
  let ok;
  try {
    const out = fn();
    ok = 1;
    return out;
  } finally {
    G.cur = before;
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
  if (from.fn && from.w.size < 2) (from.z = G.gen), each(from.l, (f) => on(f, from));
};
const off = (from, w) => from.w.delete(w) && !from.w.size && (from.fn ? each(from.l, (f) => off(f, from)) : from.in && drop(from));
const drop = (slot) => slot.s.k.forEach((x, k, all) => x === slot && all.delete(k));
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
export const changed = (w, y) => {
  const { l } = w, at = G.gen;
  // An object that was not written since `w` looked last has the same values. A computed value (without t) is asked.
  for (let i = 0; i < l.length; i += 3) if (!(l[i].t <= w.g || (y && l[i].fn)) && !Object.is(peek(l[i], l[i + 1]), l[i + 2])) return true;
  if (!y) w.g = at;
};
/** Runs a subscriber. If it changed what it read, it runs once more, and then waits for the next write. */
const run = (w) => {
  if (w.b) return; // b: it is running
  w.b = 1;
  w.at = G.gen;
  try {
    w.f();
    if (w.on && G.gen !== w.g && changed(w)) {
      w.f();
      if (process.env.NODE_ENV !== "production" && !w.said && w.on && G.gen !== w.g && changed(w))
        (w.said = 1), console.warn("[jods] A subscriber changes what it reads, each time it runs. It ran twice and stopped, so it has not seen its last change.");
    }
  } finally {
    settle(w);
    w.b = 0;
  }
};
/** What `w` changed itself is no reason to run again. */
export const settle = (w, only) => {
  if (G.gen === w.g) return;
  const { l } = w;
  for (let i = 0; i < l.length; i += 3) if (!only || only.has(l[i])) l[i + 2] = peek(l[i], l[i + 1]);
  if (!only) w.g = G.gen;
};
const wake = (n, v, key) => {
  const { s } = n, from = [n, s];
  from.k = key;
  n.t = s.t = ++G.gen;
  const copy = G.copies?.get(n.o);
  if (copy) copy.old = 1;
  s.n++;
  s.k?.forEach((slot, k) => {
    if (!holds(slot, n, k)) return;
    slot.add(v);
    from.push(slot);
  });
  s.up?.forEach((slot) => (slot.add(v), from.push(slot)));
  for (const f of from) if (f.in) (f.t = G.gen), f.n++;
  if (G.cur?.b && G.cur.a) from.forEach((f) => (G.cur.own ||= new Set()).add(f)); // own: an element writes while it draws
  if (!batches.includes(s)) return news(from);
  if (!dirty.has(s)) dirty.set(s, new Map());
  const all = dirty.get(s); // object -> the keys that were written
  for (const f of from) all.has(f) ? all.get(f).add(key) : all.set(f, new Set([key]));
};
const news = (from, keys) => {
  // now: elements. They look at once, but not before all computed values know. late: subscribers that hear of it through a computed value
  const now = [], subs = new Set(), late = new Set();
  for (const n of from) tell(n, now, subs, late);
  for (const w of late) subs.add(w);
  // c: it read something that is different now. That stays so if the value goes back: a field may show other text meanwhile.
  // y: a computed value it read may be different. To ask can take long, so it asks once, when it is about to draw.
  for (const w of now) if (!w.b && !((w.n = 0) || w.t)) {
    const y = w.y === G.gen;
    if ((w.c ||= changed(w, y)) || y) w.f();
  }
  const outer = G.running, at = G.gen;
  let error, failed;
  G.running ||= new Set();
  for (const f of from) f.s && G.running.add(f.s);
  // They run inside of the write. If one writes, others hear of that before it goes on.
  // i: how many writes it still has to hear of. For one of those before, it waits, unless this one is about something it read.
  for (const w of subs) ((w.i && outer) || dirty.size) && !late.has(w) && !reads(w, from) ? subs.delete(w) : (w.i = -~w.i);
  for (const w of subs)
    try {
      w.i--;
      // keys: after a batch it also runs for a value that was written and is the same again, as in 4.6
      if (w.on && !w.b && (changed(w) || (keys && !(w.at > at) && w.l.some((f, i) => i % 3 < 1 && keys.get(f)?.has(w.l[i + 1]))))) run(w);
    } catch (e) {
      failed ||= ((error = e), 1);
    }
  if (!outer) {
    for (const s of G.running) for (const w of s.looks) w.p = state(s);
    G.running = 0;
  }
  if (failed) throw error;
};
const reads = ({ l }, from) => from.k === undefined || l.some((f, i) => i % 3 < 1 && from.includes(f) && (f !== from[0] || l[i + 1] === from.k || l[i + 1] === ALL));
const tell = (from, now, subs, late) => {
  for (const w of from.w)
    // z: when a computed value heard of a write
    if (w.fn) w.z !== G.gen && ((w.z = G.gen), tell(w, now, late || subs));
    else w.on ? (w.a ? (late || (w.y = G.gen), now.push(w)) : subs.add(w)) : from.w.delete(w);
};
export const isOpen = (x) => (x ? batches.includes(x[NODE].s) && !x[NODE].s.f : batches.length > 0);
/** copy: of the state, for `previous` */
export const open = (x, copy) => {
  const { s } = x[NODE];
  if (!batches.includes(s)) s.q = copy;
  batches.push(s);
};
const deliver = (s) => {
  const from = dirty.get(s);
  dirty.delete(s);
  s.f = 1; // f: its readers hear of the batch
  try {
    if (from) news([...from.keys()], from);
  } finally {
    s.f = 0;
    if (!batches.includes(s)) s.q = 0;
  }
};
/** Before a write. During a batch `previous` gets its own copy of what is inside, see jods/batch. */
const before = (s, o) => {
  s.r?.(o); // r: someone keeps a record, see jods/record
  if (s.q && s.looks.size && o !== s.x.o) {
    const made = new Map();
    for (const w of s.looks) {
      if (!made.has(w.p)) made.set(w.p, s.q(w.p));
      w.p = made.get(w.p);
    }
    s.q = 0;
  }
};
/** Ends the batch that was opened last. */
export const close = () => {
  const s = batches.pop();
  if (s && !batches.includes(s)) deliver(s);
};
/** The subscribers of the store `x` hear once of the writes in `fn`. */
export const batch = (x, fn, copy) => {
  const { s } = x[NODE], at = batches.length, inside = batches.includes(s);
  open(x, copy);
  try {
    return fn();
  } catch (e) {
    // What `fn` opened on this store and did not end.
    for (let i = batches.length; --i > at; ) if (batches[i] === s) batches.splice(i, 1);
    throw e;
  } finally {
    const i = batches.lastIndexOf(s);
    if (i >= 0) batches.splice(i, 1);
    if (!inside) deliver(s); // also when `fn` left a beginBatch() open
  }
};

/** All objects below one root key, for subscribers: code that is right in 4.6 may take a list now and read it later. */
class Slot {
  constructor(s) {
    this.s = s;
    this.w = new Set();
    this.in = new WeakSet();
    this.n = 0;
    this.t = G.gen;
  }
  v() {
    return this.n;
  }
  add(v) {
    const todo = [v];
    while (todo.length) {
      v = todo.pop();
      if (typeof v !== "object" || !v) continue;
      const n = v[NODE], inner = n && n.s.x === n;
      if (inner) (n.s.up ||= new Set()).add(this); // a store inside tells it too
      v = n ? n.o : v;
      if (this.in.has(v) || !isPlain(v)) continue;
      this.in.add(v);
      if (Array.isArray(v)) for (const x of v) typeof x === "object" && todo.push(x);
      else for (const k of Object.keys(v)) todo.push(Object.getOwnPropertyDescriptor(v, k).value);
    }
  }
}
/** Is `n` below the root key `k`? One that was put there behind the back of the store is found by where it was read. */
const holds = (slot, n, k) => {
  if (slot.in.has(n.o)) return true;
  const { up } = n;
  if (!up || !(up === n.s.x ? n.at === k : holds(slot, up, k))) return;
  slot.add(n.o);
  return true;
};
const slot = (s, k, v) => {
  const all = (s.k ||= new Map());
  let at = all.get(k);
  if (!at) all.set(k, (at = new Slot(s))), at.add(v);
  if (at.l !== G.cur.l) (at.l = G.cur.l), G.cur.l.push(at, 0, at.n);
};

/** The same key twice in a row counts once. Of a long list, one note is enough: when it was written last. */
const read = (n, k, v) => {
  const { l } = G.cur;
  if (n.l !== l) (n.l = l), (n.c = Array.isArray(n.o) ? 0 : NaN);
  else if (n.j === k || n.c < 0) return;
  n.j = k;
  if (++n.c > 9) (n.c = -1), l.push(n, ALL, n.t);
  else l.push(n, k, v);
};

/** What one object of one store needs. It is also the handler of its proxy. */
class Node {
  constructor(o, s, up, at) {
    this.o = o;
    this.s = s;
    this.up = up; // up, at: where it was read first
    this.at = at;
    this.w = new Set(); // w: who read from it
    this.t = G.gen; // t: when it was written last
    this.k = 0; // k: changes with the list of keys
    this.u = 0; // u: changes with each call of push(), sort() and so on
    this.x = new Proxy(o, this);
  }
  v(k) {
    return k === KEYS ? this.k : k === MOVED ? this.u : k === ALL ? this.t : raw(Reflect.get(this.o, k, this.x));
  }
  get(o, k, me) {
    if (k === NODE) return this;
    if (this.s.x === this && k in api && !(k in o)) return (...args) => api[k](this.s, ...args);
    const v = raw(Reflect.get(o, k, me));
    if (typeof v === "function") {
      if (v[COMPUTED_SYMBOL]) return G.cur?.l.push(this, k, v), v.call(this.s.x.x);
      if (Array.isArray(o) && mutators.includes(k))
        return (...args) => {
          args = args.map(raw);
          if (process.env.NODE_ENV !== "production") args.forEach((a, i) => (k === "splice" && i < 2) || typeof a === "function" || checkStoreStateSerializable(a, path(this.s, o, o.length + i), this.s));
          before(this.s, o);
          const out = v.apply(o, args);
          this.k++;
          this.u++;
          wake(this, args);
          return out === o ? this.x : out;
        };
      return v;
    }
    if (typeof k === "symbol") return v;
    if (G.cur) read(this, k, v);
    if (typeof v !== "object" || !v) return v;
    const x = this.s.wrap(v, this, k);
    if (G.cur && this.s.x === this) {
      if (G.cur.deep?.includes(this.s)) slot(this.s, k, v);
      // 4.6: who reads a list under a root key hears of push(), sort() and so on, whatever it reads of it.
      else if (Array.isArray(v)) {
        const n = x[NODE];
        if (n && n.q !== G.cur.l) (n.q = G.cur.l), G.cur.l.push(n, MOVED, n.u);
      }
    }
    return x;
  }
  set(o, k, v) {
    v = raw(v);
    if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(v, path(this.s, o, k), this.s);
    const old = Object.getOwnPropertyDescriptor(o, k), size = o.length;
    const c = old?.value; // a computed value is read-only, unless it has a setter
    if (c?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) return !!c.set && (c.set.call(this.x, v), true);
    if (old && !old.get && Object.is(old.value, v)) return true;
    before(this.s, o);
    if (!Reflect.set(o, k, v)) return false;
    const keys = !old || o.length !== size;
    if (keys) this.k++;
    wake(this, v, keys ? undefined : k);
    return true;
  }
  deleteProperty(o, k) {
    const had = Object.hasOwn(o, k);
    if (had) before(this.s, o);
    if (!Reflect.deleteProperty(o, k)) return false;
    if (had) this.k++, wake(this);
    return true;
  }
  keys() {
    const l = G.cur?.l;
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
const copyOf = (s) => watch(0, () => {
  const { o, x } = s.x, out = { ...o };
  for (const k in out) if (out[k]?.[COMPUTED_SYMBOL]) try { out[k] = x[k]; } catch {}
  return out;
});
const state = (s) => (s.g !== G.gen && ((s.g = G.gen), (s.now = copyOf(s))), s.now);

/** `w` hears of every change in the store, and in stores inside. */
const whole = (w, s, n = s.n) => {
  w.l.all = 1;
  const { o } = s.x, was = G.cur;
  G.cur = w;
  w.l.push(s, 0, n);
  for (const k in o) {
    const v = Object.getOwnPropertyDescriptor(o, k)?.value;
    if (typeof v === "object" && v) slot(s, k, v);
  }
  G.cur = was;
};
/** Development: where in the store is this object? Asked only for a warning. */
const path = (s, o, k) => ({ toString() {
  const seen = new Set(), look = (x, at) => {
    if (x === o) return at;
    if (typeof x !== "object" || !x || seen.has(x) || x[NODE]) return;
    seen.add(x);
    for (const k in x) {
      const found = look(Object.getOwnPropertyDescriptor(x, k)?.value, Array.isArray(x) ? `${at}[${k}]` : at ? at + "." + k : k);
      if (found !== undefined) return found;
    }
  }, at = look(s.x.o, "") ?? "";
  return Array.isArray(o) ? `${at}[${String(k)}]` : at ? at + "." + String(k) : String(k);
} });

const api = {
  getState: (s) => (G.cur && whole(G.cur, s), { ...s.x.o }),
  toJSON: (s) => api.getState(s),
  setState(s, partial) {
    const { o, x } = s.x, prevState = { ...o }, changedKeys = new Set();
    batch(s.x.x, () => {
      for (const [k, v] of Object.entries(partial || {})) {
        const old = o[k];
        if (old?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) {
          if (process.env.NODE_ENV !== "production" && !old.set) console.warn(`[jods] setState ignored read-only computed key "${k}"`);
        } else if (!(k in o) || !Object.is(old, raw(v))) changedKeys.add(k), (x[k] = v);
      }
    });
    return changedKeys.size ? { changedKeys, prevState, currentState: { ...o } } : null;
  },
  subscribe(s, fn, options) {
    const takes = fn.length || /^[^(]*\([^)]*(\.\.\.|=)/.test("" + fn); // it is given the state: also `(...args)` and `(state = {})`
    const looks = takes || /arguments|native code|bytecode/.test("" + fn); // could it look at the state? When unsure, yes
    const w = { on: 1, l: [], deep: [s], p: looks && state(s), f() {
      const old = w.l, is = looks && state(s), was = w.p, { n } = s;
      w.p = is;
      watch(w, () => {
        fn(is, was);
        // It read nothing, now or before: it wants to know about everything.
        if (!w.l.length) {
          again(old, w.l);
          // It read from an object that was replaced meanwhile, and has not seen the new one: everything counts.
          if (old.every((v, i) => i % 3 < 2 || typeof v !== "object" || Object.is(v, w.l[i]))) old.length || whole(w, s, n);
          else for (const at of new Set(old.map((from, i) => i % 3 ? s : from.s || (from.x ? from : s)))) whole(w, at);
        }
        // It takes the state, and read no key of this store itself.
        else if ((takes || w.l.all) && w.l.every((from, i) => i % 3 || from !== s.x)) whole(w, s, n);
      });
    } };
    if (looks) s.looks.add(w);
    const end = () => (s.looks.delete(w), stop(w));
    if (options?.skipInitialCall) watch(w, () => whole(w, s));
    else
      try {
        w.b = 1;
        w.f();
        settle(w); // what it writes in the first call does not call it again
      } catch (e) {
        end();
        throw e;
      }
    w.b = 0;
    return end;
  },
};

export function createStore(initial) {
  if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(initial);
  const nodes = new WeakMap(), s = { w: new Set(), looks: new Set(), n: 0, t: G.gen, v: () => s.n, wrap(o, up, at) {
    if (o[NODE] || !isPlain(o)) return o;
    let n = nodes.get(o);
    if (!n) nodes.set(o, (n = new Node(o, s, up, at)));
    return n.x;
  } };
  s.s = s;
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
      return c.u();
    } finally {
      G.cur?.l.push(c, 0, is());
    }
  };
  c.fn = fn;
  c.l = [];
  c.w = new Set();
  c.by = c;
  // h: new each time it ran. It can give the same list, with something else in it.
  const is = () => (typeof c.r === "object" && c.r && !c.e ? c.h : c.r);
  c.v = () => (c.u(), is());
  c.u = () => {
    if (c.by !== c.me || (c.q !== G.gen && !(c.w.size && c.z <= c.q && !dirty.size) && changed(c))) {
      const old = c.l, was = c.r, other = c.by !== c.me;
      c.by = c.me;
      c.on = 1;
      c.e = 0;
      // e: it threw, and c.r is the error. Who reads it gets the same error until something changes.
      const w = { l: [] };
      try { c.r = watch(w, () => fn.call(c.me)); } catch (e) { (c.r = e), (c.e = 1), again(old, w.l); } // it did not get to all it reads
      if (!other || was !== c.r) c.h = {};
      c.l = w.l;
      c.g = w.g;
      if (c.w.size) relink(c, old);
      c.on = 0;
    }
    c.q = G.gen;
    if (c.e) throw c.r;
    return c.r;
  };
  Object.defineProperty(c, COMPUTED_SYMBOL, { value: true });
  return c;
}
