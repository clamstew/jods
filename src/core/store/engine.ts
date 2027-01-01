// The whole store. README.md says how it works. Every read is written down as [source, key, value]. After a write, whoever read from that
// object compares, and runs again if a value is different now.
import { checkStoreStateSerializable } from "./serializable";
import { COMPUTED_SYMBOL, type ComputedValue } from "../computed-value";
export * from "../computed-value"; // so that dist/engine.js has all of the core
import type { ComputeFunction } from "../../types";

/** [source, key, value], one after the other in one flat list. */
type Log = any[] & { k?: Source; o?: Set<Watcher>; x?: any; sy?: number }; // k: whose list of keys was read last. o: runs of computed values that it read before they were done. x: see noted(). sy: a Symbol key was read

/** Someone who reads: a subscriber, an element, or a computed value while it runs. */
export interface Watcher {
  l: Log; // l: what it read
  f(): void; // f: runs when something it read is different
  on?: number; // on: it did not stop
  a?: number; // a: an element. It is told at once and draws later
  b?: number; // b: it is running, or drawing
  g?: number; // g: the number of the last write it knows of
  c?: any; // c: something it read is different, whatever comes later
  t?: number; // t: a drawing is planned
  y?: number; // y: the write that may have changed a computed value it read
  n?: any; // n: used by elements
  at?: number; // at: the write it last ran for
  d?: StoreSource; // d: own store, a subscriber follows this one as a whole when it takes another store
  own?: Set<Source> | 0; // own: what an element writes while it draws
  was?: Log | 0; // was: what it read before, while it runs. It still listens to that
}

/** Something that can be read: an object of a store, a whole store, or a computed value. */
export interface Source {
  w: Set<any>; // w: who listens
  v(k?: any): any; // v: the value of now
  t?: number; // t: the number of the last write
  s?: any; // s: its store
  m?: Log; // m: a mark while a watcher changes what it listens to
  fn?: any; // fn: the function of a computed value
  l?: any; // l: what a computed value read, or a mark for who read here last
  z?: number; // z: the write a computed value heard of last
  ks?: Map<any, Iterable<any>> | 0; // ks: who hears of a write to a key, until someone listens to something else. See tell()
  n?: any; // n: goes up with each write
  [more: string]: any;
}

/** One store. */
export interface StoreSource extends Source {
  x: Node; // x: its root object
  n: number; // n: goes up with each write
  f?: number; // f: its readers hear of a batch right now
  h?: Set<(n: any) => void>; // h: history hook, runs before the object of a node changes
  r?: WeakRef<StoreSource>; // r: store ref, itself once someone followed it as a whole
  in?: WeakSet<object>; // in: inside set, all objects in it once somebody looked. See add()
  up?: Set<WeakRef<StoreSource>>; // up: outer stores, the stores that have this one inside
  wrap(o: any, up?: Node, at?: PropertyKey): any;
}

export const NODE: any = /*#__PURE__*/ Symbol.for("jods.n");
const KEYS: any = /*#__PURE__*/ Symbol(), ALL: any = /*#__PURE__*/ Symbol();
export const isPlain = (v: any, p = Object.getPrototypeOf(v)) => Array.isArray(v) || !p || p === Object.prototype;
const nodeOf = (v: any): any => (typeof v === "object" && v ? v[NODE] : 0);
/** The store itself, when `v` is one. */
export const storeOf = (v: any): StoreSource | undefined => {
  const n = nodeOf(v);
  return n && n.s.x === n ? n.s : undefined;
};
/** What is stored at `k`, without running a getter. */
export const valueAt = (o: any, k: PropertyKey): any => Object.getOwnPropertyDescriptor(o, k)?.value;
/** The object behind a proxy. A store inside a store stays one: it tells its own readers. */
export const raw = (v: any): any => {
  const n = nodeOf(v);
  return n && n.s.x !== n ? n.o : v;
};
/** The object behind a proxy, of a store too. */
export const bare = (v: any): any => nodeOf(v)?.o || v;
/** What `fn` reads is nobody's dependency. */
export const untracked = <T>(fn: () => T): T => {
  const was = G.cur;
  G.cur = null;
  try {
    return fn();
  } finally {
    G.cur = was;
  }
};

/**
 * What all copies of this version on one page have in common, for example one by `import` and one by `require`:
 * cur: who reads now. gen: counts all writes. batches: the open ones.
 * dirty: what was written in them, store -> object -> keys. copies, round: for jods/json. round counts the writes to something inside of a copy. lazy: stores that someone follows as a whole, and nobody knows yet if other stores are inside.
 * hint: development, called when a subscriber ran twice. See index.dev.ts
 */
export const G: {
  cur: any;
  gen: number;
  batches: StoreSource[];
  dirty: Map<StoreSource, Map<Source, Set<any>>>;
  copies?: WeakMap<object, any>;
  round: number;
  lazy: Set<WeakRef<StoreSource>>;
  hint?: (w: Watcher) => void;
} = ((globalThis as any)[Symbol.for("jods.6")] ||= { cur: undefined, gen: 0, batches: [], dirty: new Map(), round: 0, lazy: new Set() });
const { batches, dirty, lazy } = G;
/** jods/json: the last copy of each object. A write marks it as old. */
export const copiesOf = () => (G.copies ||= new WeakMap());

/** Runs `fn` and writes down on `w` what it reads. Without `w` nothing is written down. */
export const watch = <T>(w: Watcher | 0, fn: () => T): T => {
  const before = G.cur, old = w ? w.l : undefined;
  G.cur = w || null;
  if (w) {
    w.was = old;
    w.l = [];
    w.g = G.gen;
    w.c = 0;
  }
  let ok;
  try {
    const out = fn();
    ok = 1;
    return out;
  } finally {
    G.cur = before;
    if (w) {
      if (!ok && old) again(old, w);
      relink(w, old || []);
      w.was = 0;
    }
  }
};
/**
 * `w` read less than before, so what it read before still counts, with the values of now. What it read again, at the same
 * place, is there already: the list of a function that throws each time would grow for ever.
 */
export const again = (old: Log, w: Watcher) => {
  const { l } = w;
  for (let i = 0; i < old.length; i += 3) {
    const from = old[i], k = old[i + 1];
    if (from !== l[i] || k !== l[i + 1]) {
      const v = peek(from, k);
      if (from.v !== Object) l.push(from, k, v);
      if (!Object.is(v, old[i + 2])) unseen(w, from, k, v);
    }
  }
};
/** `w` did not look at `v`, the new value of what it read. An object can change inside, so it hears of all changes in that store. */
const unseen = (w: Watcher, from: any, k: any, v: any): void => {
  if (Object(v) !== v && typeof k !== "symbol" && k !== "length") return; // symbol, length: an object has other keys, or a list other rows
  if (from.fn) each(from.l, (f) => unseen(w, f, k, v));
  else if (!w.l.includes(from.s)) whole(w, from.s);
};
/** `from` wakes `w`. A computed value listens to what it read only while someone listens to it, so nothing keeps it alive. */
const on = (from: Source, w: any): void => {
  from.ks = 0;
  if (from.w.has(w)) return;
  from.w.add(w);
  if (from.fn && from.w.size < 2) {
    from.z = G.gen;
    each(from.l, (f) => on(f, from));
  }
};
const off = (from: Source, w: any): any => ((from.ks = 0), from.w.delete(w)) && !from.w.size && from.fn && each(from.l, (f) => off(f, from));
const each = (log: Log, fn: (from: Source) => void) => {
  for (let i = 0; i < log.length; i += 3) if (log[i] !== log[i - 3]) fn(log[i]);
};
const relink = (w: any, old: Log) => {
  const { l } = w;
  // Mostly it reads the same as before, and then it listens to all of it already.
  if (w.on && l.length === old.length && l.every((x: any, i: number) => i % 3 > 1 || x === old[i])) return;
  if (w.on) each(l, (f) => ((f.m = l), on(f, w)));
  each(old, (f) => f.m !== l && off(f, w));
};
export const stop = (w: Watcher) => {
  w.on = 0;
  each(w.l, (f) => off(f, w));
};
/** The value of now. A computed value that throws is different after each run, so its readers see the error themselves. */
const peek = (n: Source, k: any) => {
  try {
    return n.v(k);
  } catch (e) {
    return n.h || e;
  }
};
/** Is a value that `w` read different now? */
export const changed = (w: Watcher, y?: boolean): true | undefined => {
  const { l } = w, at = G.gen;
  // An object that was not written since `w` looked last has the same values. A computed value (without t) is asked.
  for (let i = 0; i < l.length; i += 3) if (!(l[i].t <= w.g! || (y && l[i].fn)) && !Object.is(peek(l[i], l[i + 1]), l[i + 2])) return true;
  if (!y) w.g = at;
};
/** Runs a subscriber. If it changed what it read, it runs once more, and then waits for the next write. */
const run = (w: Watcher): void => {
  if (w.b) return; // b: it is running
  w.b = 1;
  w.at = G.gen;
  try {
    w.f();
    if (w.on && G.gen !== w.g && changed(w)) {
      w.f();
      G.hint?.(w);
    }
  } finally {
    settle(w);
    w.b = 0;
  }
};
/** What `w` changed itself is no reason to run again. */
export const settle = (w: Watcher, only?: Set<Source>): void => {
  if (G.gen === w.g) return;
  refresh(w, only);
  if (!only) w.g = G.gen;
};
/** The values of now in its list, without running it. */
const refresh = (w: Watcher, only?: Set<Source>): void => {
  const { l } = w, n = l.length;
  for (let i = 0; i < n; i += 3) if (!only || only.has(l[i])) {
    const v = peek(l[i], l[i + 1]);
    if (Object.is(v, l[i + 2])) continue;
    l[i + 2] = v;
    if (w.on) unseen(w, l[i], l[i + 1], v);
  }
  if (l.length > n) {
    l.x = 0;
    each(l.slice(n), (f) => on(f, w));
  }
};
/** `n` will be written. A history keeps a copy from before, also when it belongs to a store around this one. */
export const note = (n: Node) => {
  const { s } = n;
  // A store can be inside of another one. Who follows that one as a whole hears of it too.
  for (const r of lazy) {
    const all = r.deref();
    if (all !== s) lazy.delete(r);
    if (all && all !== s) {
      all.in = new WeakSet();
      add(all, all.x.o);
    }
  }
  s.h?.forEach((f) => f(n));
  s.up?.forEach((r) => r.deref()?.h?.forEach((f) => f(n)));
};
/** `n` was written: this key, or without one maybe all of them. v: what is new in it. of: whose batch it is in, for an undo also when `n` is in a store inside. */
export const wake = (n: Node, v: any, key?: PropertyKey, of = n.s): void => {
  const { s } = n, from: Source[] & { k?: PropertyKey } = [n, s];
  from.k = key;
  n.t = s.t = ++G.gen;
  const copy = G.copies?.get(n.o);
  if (copy) {
    copy.old = (copy.of || copy).old = 1; // no `of`: json() of 6.2.3 or before, on the same page
    if (copy.up) G.round++;
  }
  s.n++;
  if (s.in && typeof v === "object" && v) add(s, v);
  s.up?.forEach((r) => {
    const all = r.deref();
    if (!all) return s.up!.delete(r);
    if (typeof v === "object" && v) add(all, v);
    all.t = G.gen;
    all.n++;
    from.push(all);
  });
  if (G.cur?.b && G.cur.a) from.forEach((f) => (G.cur.own ||= new Set()).add(f)); // own: an element writes while it draws
  if (!batches.includes(of)) return news(from);
  if (!dirty.has(of)) dirty.set(of, new Map());
  const all = dirty.get(of)!; // object -> the keys that were written
  for (const f of from) {
    if (!all.has(f)) all.set(f, new Set());
    all.get(f)!.add(f === n ? key : undefined);
  }
};
export const news = (from: Source[] & { k?: PropertyKey }, keys?: Map<Source, Set<any>>): void => {
  // now: elements. They look at once, but not before all computed values know. late: subscribers that hear of it through a computed value
  const now: Watcher[] = [], subs = new Set<Watcher>(), late = new Set<Watcher>();
  // Those who follow a store as a whole come last: jods/history ends the step there.
  const told = (n: Source) => tell(n, now, subs, late, keys ? keys.get(n) : n === from[0] ? from.k : undefined);
  for (const n of from) if (!n.wrap) told(n);
  for (const n of from) if (n.wrap) told(n);
  const direct = keys && new Set(subs);
  for (const w of late) subs.add(w);
  // c: it read something that is different now. That stays so if the value goes back: a field may show other text meanwhile.
  // y: a computed value it read may be different. To ask can take long, so it asks once, when it is about to draw.
  for (const w of now) if (!w.b && !((w.n = 0) || w.t)) {
    const y = w.y === G.gen;
    if ((w.c ||= changed(w, y)) || y) w.f();
  }
  const at = G.gen;
  let error: any, failed;
  // They run inside of the write. If one writes, others hear of that before it goes on.
  for (const w of subs)
    try {
      // keys: after a batch it also runs for a value that was written and is the same again, as in 4.6
      if (w.on && !w.b && (changed(w) || (keys && !(w.at! > at) && direct!.has(w)))) run(w);
    } catch (e) {
      failed ||= ((error = e), 1);
    }
  if (failed) throw error;
};
/** Did `w` note one of `keys` of `from`, or all of them? */
const noted = (w: Watcher, from: Source, keys: any): any => {
  const l = w.was || w.l;
  let { x } = l, i = 0;
  const is = (k: any) => k === keys || k === ALL || k === KEYS || keys.has?.(k);
  // x: how often it was asked since it ran. After many writes, the keys of each object: to go through a long list takes long each time.
  if (x > 31) for (x = l.x = new Map(); i < l.length; i += 3) if (!x.get(l[i])?.push(l[i + 1])) x.set(l[i], [l[i + 1]]);
  if (x?.get) return x.get(from)?.some(is);
  if (l.length > 99) l.x = -~x;
  for (; i < l.length; i += 3) if (l[i] === from && is(l[i + 1])) return true;
};
/** Who listens to `from` hears of it. keys: the key that was written there, or a set of them, or undefined for all. Who read only others has nothing to do. */
export const tell = (from: Source, now: Watcher[], subs: Set<Watcher>, late?: Set<Watcher>, keys?: any): void => {
  let who: Iterable<any> = from.w;
  if (keys?.has?.(undefined)) keys = 0;
  // Many listen to one object: ask each of them only once per key. A list of many objects would only need more memory for it.
  if (keys && !keys.has && from.w.size > 9) {
    const ks = (from.ks ||= new Map());
    who = ks.get(keys) || [...who].filter((w) => noted(w, from, keys));
    // Not for many keys that most of them read: that would need too much memory.
    if (ks.size < 50 || !(who as Watcher[])[from.w.size >> 1]) ks.set(keys, who);
    keys = 0;
  }
  for (const w of who)
    if (!w.fn && !w.on) from.w.delete(w);
    else if (!keys || noted(w, from, keys))
      // z: when a computed value heard of a write
      if (w.fn) {
        if (w.z === G.gen) continue;
        w.z = G.gen;
        tell(w, now, late || subs);
      } else if (w.a) {
        if (!late) w.y = G.gen;
        now.push(w);
      } else subs.add(w);
};
/** Is a batch open, of the store `x` or of any one? */
export const isOpen = (x?: any): boolean => (x ? batches.includes(x[NODE].s) && !x[NODE].s.f : batches.length > 0);
export const open = (x: any) => void batches.push(x[NODE].s);
/** In a batch of the store `x`: who listens to all of it hears of its end, also when only a store inside is written. */
export const later = (x: any): void => {
  const { s } = x[NODE];
  if (!dirty.has(s)) dirty.set(s, new Map([[s, new Set([undefined])]]));
};
/** Tells the readers of `s` what a batch wrote. */
export const deliver = (s: StoreSource): void => {
  const from = dirty.get(s);
  dirty.delete(s);
  s.f = 1; // f: its readers hear of the batch
  try {
    if (from) news([...from.keys()], from);
  } finally {
    s.f = 0;
  }
};
/** Ends the batch that was opened last. */
export const close = () => {
  const s = batches.pop();
  if (s && !batches.includes(s)) deliver(s);
};

/** The same key twice in a row counts once. Of a long list, one note is enough: when it was written last. */
const read = (n: Node, k: PropertyKey, v: any) => {
  const { l } = G.cur;
  if (n.l !== l) {
    n.l = l;
    n.j = KEYS;
    n.c = Array.isArray(n.o) ? 0 : NaN;
  }
  if (n.c! < 0 || n.j === k) return;
  n.j = k;
  if (++n.c! > 9) {
    n.c = -1;
    l.push(n, ALL, n.t);
  } else l.push(n, k, v);
};

/** What one object of one store needs. It is also the handler of its proxy. */
class Node implements Source {
  declare o: any; // o: the object
  declare s: StoreSource;
  declare up?: Node; // up, at: where it was read first
  declare at?: PropertyKey;
  declare w: Set<any>;
  declare t: number;
  declare k: number; // k: changes with the list of keys
  declare ks?: Map<any, Iterable<any>> | 0;
  declare x: any; // x: its proxy
  declare l: any; // l, c, j: who read here last, how much, and which key. See read()
  declare c?: number;
  declare j?: PropertyKey;
  declare y?: number; // y: active sync() refcount
  constructor(o: any, s: StoreSource, up?: Node, at?: PropertyKey) {
    this.o = o;
    this.s = s;
    this.up = up;
    this.at = at;
    this.w = new Set();
    this.t = G.gen;
    this.k = 0;
    this.x = new Proxy(o, this);
  }
  v(k: any) {
    return k === KEYS ? this.k : k === ALL ? this.t : raw(Reflect.get(this.o, k, this.x));
  }
  get(o: any, k: any, me: any): any {
    if (k === NODE) return this;
    if (this.s.x === this && k in api && !(k in o)) return (...args: any[]) => (api as any)[k](this.s, ...args);
    const v = raw(Array.isArray(o) ? (o as any)[k] : Reflect.get(o, k, me)); // me: for a getter
    if (typeof v === "function") {
      if (v[COMPUTED_SYMBOL]) return G.cur?.l.push(this, k, v), v.call(this.s.x.x);
      if (Array.isArray(o) && mutators.includes(k))
        return (...args: any[]) => {
          args = args.map(raw);
          if (process.env.NODE_ENV !== "production") args.forEach((a, i) => (k === "splice" && i < 2) || typeof a === "function" || checkStoreStateSerializable(a, path(this.s, o, o.length + i), this.s));
          note(this);
          const out = v.apply(o, args);
          this.k++;
          wake(this, args);
          return this.s.wrap(out); // what pop(), shift() and splice() take out is often changed and put back
        };
      return v;
    }
    // sy: a user Symbol key is not tracked. Well-known symbols read as "Symbol.*".
    if (typeof k === "symbol") return G.cur?.l && k.description?.[6] !== "." && (G.cur.l.sy = 1), v;
    if (G.cur) read(this, k, v);
    if (typeof v !== "object" || !v) return v;
    return this.s.wrap(v, this, k);
  }
  set(o: any, k: string, v: any) {
    v = raw(v);
    if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(v, path(this.s, o, k), this.s);
    const old = Object.getOwnPropertyDescriptor(o, k), size = o.length;
    const c = old?.value; // a computed value is read-only, unless it has a setter
    if (c?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) return !!c.set && (c.set.call(this.x, v), true);
    if (old && !old.get && !old.set && Object.is(c, v)) return true;
    note(this);
    if (!Reflect.set(o, k, v)) return false;
    const keys = !old || o.length !== size;
    if (keys && typeof k !== "symbol") this.k++; // Symbol keys sit outside the JSON key set
    wake(this, v, (keys && Array.isArray(o)) || old?.set ? undefined : k); // of a list, `length` can change too, and a setter can write any key
    return true;
  }
  deleteProperty(o: any, k: string) {
    const had = Object.hasOwn(o, k);
    if (had) note(this);
    if (!Reflect.deleteProperty(o, k)) return false;
    if (had) {
      if (typeof k !== "symbol") this.k++;
      this.ks = 0; // so it has no more keys than the object
      wake(this, 0, k);
    }
    return true;
  }
  keys() {
    const l = G.cur?.l;
    if (l && l.k !== this) l.push((l.k = this), KEYS, this.k);
  }
  has(o: any, k: PropertyKey) {
    return this.keys(), k in o;
  }
  getOwnPropertyDescriptor(o: any, k: PropertyKey) {
    return this.keys(), Reflect.getOwnPropertyDescriptor(o, k);
  }
  ownKeys(o: any) {
    return this.keys(), Reflect.ownKeys(o);
  }
}
const mutators = ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"];

/** `w` hears of every change in the store. */
const whole = (w: Watcher, s: StoreSource, n = s.n) => {
  if (!s.r) lazy.add((s.r = new WeakRef(s)));
  w.l.push(s, 0, n);
};
/** `v` is in `s` now, with all that is inside. To look at all of a large store takes long, so it is done once, when another store is written. */
const add = (s: StoreSource, v: any) => {
  const todo = [v];
  while (todo.length) {
    v = todo.pop();
    const other = storeOf(v);
    if (other && other !== s) (other.up ||= new Set()).add(s.r!);
    v = bare(v);
    if (typeof v !== "object" || !v || s.in!.has(v) || !isPlain(v)) continue;
    s.in!.add(v);
    for (const k of Object.keys(v)) todo.push(valueAt(v, k));
  }
};
/** Development: where in the store is this object? Asked only for a warning. */
const path = (s: StoreSource, o: any, k: any): any => ({ toString() {
  const seen = new Set(), look = (x: any, at: string): string | undefined => {
    if (x === o) return at;
    if (typeof x !== "object" || !x || seen.has(x) || x[NODE]) return;
    seen.add(x);
    for (const k in x) {
      const found = look(valueAt(x, k), Array.isArray(x) ? `${at}[${k}]` : at ? at + "." + k : k);
      if (found !== undefined) return found;
    }
  }, at = look(s.x.o, "") ?? "";
  return Array.isArray(o) ? `${at}[${String(k)}]` : at ? at + "." + String(k) : String(k);
} });

/**
 * What `w` follows when it takes all of `s`. A subscriber follows only its own store then, as in 4.x: one that saves
 * two stores, and writes the time into the other one, would never end. Single keys of another store wake it.
 */
export const followed = (w: Watcher, s: StoreSource): StoreSource => w.d || s;
export const api = {
  getState: (s: StoreSource) => (G.cur && whole(G.cur, followed(G.cur, s)), { ...s.x.o }),
  toJSON: (s: StoreSource): any => api.getState(s),
  subscribe(s: StoreSource, fn: () => void, options?: { skipInitialCall?: boolean }) {
    const w: Watcher = { on: 1, l: [], d: s, f() {
      const old = w.l, { n } = s;
      watch(w, () => {
        fn();
        if (w.l.length || w.l.sy) return;
        // It read nothing: what it read before still counts. Nothing before either: it wants to know about everything.
        if (!old.length && !old.sy) return whole(w, s, n);
        if (w.on) {
          w.l = old;
          refresh(w);
        }
      });
    } };
    if (options?.skipInitialCall) watch(w, () => whole(w, s));
    else
      try {
        w.b = 1;
        w.f();
        settle(w); // what it writes in the first call does not call it again
      } catch (e) {
        stop(w);
        throw e;
      }
    w.b = 0;
    // Attach Symbol.dispose so `using stop = store.subscribe(...)` unsubscribes at block exit.
    const off: any = () => stop(w);
    if (Symbol.dispose) off[Symbol.dispose] = off;
    return off;
  },
};
/** Writes in one step what is different in `part`. A computed value stays, unless `part` has another one for it. */
export const assign = (store: any, part: any): void => {
  const o = bare(store);
  open(store);
  try {
    for (const k of Object.keys(part)) {
      const v = part[k], old = o[k];
      if (old?.[COMPUTED_SYMBOL] ? v?.[COMPUTED_SYMBOL] : !(k in o && Object.is(old, v))) store[k] = v;
    }
  } finally {
    close();
  }
};

export function createStore(initial: any): any {
  if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(initial);
  const nodes = new WeakMap<object, Node>(), s = { w: new Set(), n: 0, t: G.gen, v: () => s.n, wrap(o: any, up?: Node, at?: PropertyKey) {
    let n = nodes.get(o);
    if (!n) {
      if (nodeOf(o) !== undefined || !isPlain(o)) return o; // 0: it is no object
      nodes.set(o, (n = new Node(o, s, up, at)));
    }
    return n.x;
  } } as unknown as StoreSource;
  s.s = s;
  const all: any = Object.getOwnPropertyDescriptors(initial);
  // A `get` is a computed value that keeps no result. So JSON, undo and what loads data leave it alone.
  for (const k in all) {
    const { get, set, enumerable } = all[k];
    if (get) all[k] = { value: Object.assign(function (this: any) { return get.call(this); }, { [COMPUTED_SYMBOL]: true, set }), enumerable, configurable: true, writable: true };
  }
  s.x = new Node(Object.defineProperties({}, all), s);
  return s.x.x;
}

/** A value made from others. It runs again only when it is read and something it read is different. */
export function computed<T, S = any>(fn: ComputeFunction<T>): ComputedValue<T, S> {
  const c: any = function (this: any, inst?: S) {
    const me = this !== undefined && this !== globalThis ? this : inst || c.me;
    const l: Log | undefined = G.cur?.l;
    const unfinished = (runs: Iterable<Watcher>) => {
      for (const w of runs) (l!.o ||= new Set()).add(w);
    };
    if (c.on) {
      // It is running and reads itself, maybe through others: json() inside of a computed value asks all of them.
      if (l) {
        l.push(c, 0, c.r);
        unfinished([c.on]);
      }
      return c.r;
    }
    c.me = me;
    try {
      return c.u();
    } finally {
      // Not done: who reads it listens to what it read, so that no two listen to each other.
      if (l && c.x) {
        for (const x of c.l) l.push(x);
        unfinished(c.x);
      } else if (l) l.push(c, 0, is());
    }
  };
  c.fn = fn;
  c.l = [];
  c.w = new Set();
  c.by = c;
  // h: new each time it ran. It can give the same list, with something else in it, or throw a text that it returns later.
  const is = () => (c.e || (typeof c.r === "object" && c.r) ? c.h : c.r);
  c.v = () => (c.on ? {} : (c.u(), is()));
  c.u = () => {
    const other = c.by !== c.me;
    // When someone listens, it heard of every write.
    if (other || c.x || (c.q !== G.gen && !(c.w.size && c.z <= c.q && !dirty.size))) {
      const w = (c.on = { l: [], b: 1 } as unknown as Watcher), old = c.l, was = c.r;
      try {
        // x: it read these runs before they were done, so it counts only while they run.
        if (other || (c.x ? c.q !== G.gen || ![...c.x].some((run: Watcher) => run.b) : changed(c))) {
          c.by = c.me;
          // e: it threw, and c.r is the error. Who reads it gets the same error until something changes.
          c.e = 0;
          try {
            c.r = watch(w, () => fn.call(c.me));
          } catch (e) {
            c.r = e;
            c.e = 1;
            again(old, w); // it did not get to all it reads
          }
          if (!other || was !== c.r) c.h = {};
          c.l = w.l;
          c.x = w.l.o;
          if (c.x) {
            // Without itself, and each only once: many that read each other would double it each time.
            const seen = new Map<Source, Set<any>>();
            let keep: boolean;
            c.l = w.l.filter((from, i, l) => {
              if (i % 3) return keep;
              if (!seen.has(from)) seen.set(from, new Set());
              const keys = seen.get(from)!;
              keep = from !== c && !keys.has(l[i + 1]);
              keys.add(l[i + 1]);
              return keep;
            });
            c.x.delete(w);
            if (!c.x.size) c.x = 0;
          }
          c.g = w.g;
          if (c.w.size) relink(c, old);
        }
      } finally {
        c.on = w.b = 0;
      }
    }
    c.q = G.gen;
    if (c.e) throw c.r;
    return c.r;
  };
  Object.defineProperty(c, COMPUTED_SYMBOL, { value: true });
  return c;
}
