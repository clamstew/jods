// The whole store. README.md says how it works. Every key has the number of its last write. Every read is written down as
// [source, key, number of now]. Who read from it looks later if one of the keys has a higher number, and only then runs again.
import { checkStoreStateSerializable } from "./serializable";
import { COMPUTED_SYMBOL, type ComputedValue } from "../computed-value";
export * from "../computed-value"; // so that dist/engine.js has all of the core
import type { ComputeFunction } from "../../types";

/** [source, key, when], one after the other in one flat list. */
type Log = any[] & {
  k?: Source; // k: whose list of keys was read last
  o?: Set<any>; // o: runs of computed values that it read before they were done
  c?: any; // c: there are computed values in it
  n?: number; // n: how often a write asked it
  i?: Set<any>; // i: all that is in it, when it is long and asked often. See deliver()
};

/** Someone who reads: a subscriber, an element, or a computed value while it runs. */
export interface Watcher {
  l: Log; // l: what it read
  f(): void; // f: runs when something it read was written
  on?: number; // on: it did not stop
  a?: number; // a: an element. It draws later, and all elements are asked then
  b?: number; // b: it is running, or drawing
  o?: any; // o: an element that draws in any case
  n?: any; // n: used by elements
  p?: any; // p: used by elements
  d?: StoreSource; // d: own store, a subscriber follows this one as a whole when it takes another store
  own?: Set<Source> | 0; // own: what an element writes while it draws
  q?: Set<StoreSource>; // q: the stores that tell it
}

/** Something that can be read: an object of a store, a whole store, or a computed value. */
export interface Source {
  v(k?: any): number; // v: the number of the last write to `k`
  t?: number; // t: the number of the last write to any of it. Nothing to look for when that is old
  s?: any; // s: its store
  fn?: any; // fn: the function of a computed value
  l?: any; // l: what a computed value read, or a mark for who read here last
  [more: string]: any;
}

/** One store. */
export interface StoreSource extends Source {
  x: Node; // x: its root object
  w: Set<Watcher>; // w: subscribers that read something here
  f?: number; // f: its readers hear of a batch right now
  h?: Set<() => void>; // h: history hook, records a write before anybody hears of it
  e?: Set<() => void>; // e: history hook, after everybody heard of it
  r?: WeakRef<StoreSource>; // r: store ref, itself once someone followed it as a whole
  in?: WeakSet<object>; // in: inside set, all objects in it once somebody looked. See add()
  up?: Set<WeakRef<StoreSource>>; // up: outer stores, the stores that have this one inside
  wrap(o: any): any;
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
const valueAt = (o: any, k: PropertyKey): any => Object.getOwnPropertyDescriptor(o, k)?.value;
/** The object behind a proxy. A store inside a store stays one: it tells its own readers. */
export const raw = (v: any): any => {
  const n = nodeOf(v);
  return n && n.s.x !== n ? n.o : v;
};
/** The object behind a proxy, of a store too. */
export const bare = (v: any): any => nodeOf(v)?.o || v;
/** What `fn` reads is nobody's dependency. */
export const untracked = <T>(fn: () => T): T => watch(0, fn);

/**
 * What all copies of this version on one page have in common, for example one by `import` and one by `require`:
 * cur: who reads now. gen: counts all writes. batches: the open ones. els: the elements on the page. due: they will be asked soon.
 * copies, round: for jods/json. round counts the writes to something inside of a copy. lazy: stores that someone follows as a whole, and nobody knows yet if other stores are inside.
 * hint: development, called when a subscriber ran twice. See index.dev.ts
 */
export const G: {
  cur: any;
  gen: number;
  batches: StoreSource[];
  els: Set<Watcher>;
  due?: number;
  copies?: WeakMap<object, any>;
  round: number;
  lazy: Set<WeakRef<StoreSource>>;
  hint?: (w: Watcher) => void;
} = ((globalThis as any)[Symbol.for("jods.7")] ||= { cur: undefined, gen: 1, batches: [], els: new Set(), round: 0, lazy: new Set() });
const { batches, els, lazy } = G;
/** jods/json: the last copy of each object. A write marks it as old. */
export const copiesOf = () => (G.copies ||= new WeakMap());

/** Runs `fn` and writes down on `w` what it reads. Without `w` nothing is written down. */
export const watch = <T>(w: Watcher | 0, fn: () => T): T => {
  const before = G.cur, old = w && w.l;
  G.cur = w || null;
  if (w) w.l = [];
  let ok;
  try {
    const out = fn();
    ok = 1;
    return out;
  } finally {
    G.cur = before;
    if (w && !ok) again(old as Log, w);
  }
};
/**
 * `w` read less than before, so what it read before still counts. What it read again, at the same place, is there already:
 * the list of a function that throws each time would grow for ever.
 */
export const again = (old: Log, w: Watcher) => {
  const { l } = w;
  for (let i = 0; i < old.length; i += 3) if (old[i] !== l[i] || old[i + 1] !== l[i + 1]) l.push(old[i], old[i + 1], old[i + 2]);
  settle(w);
};
export const stop = (w: Watcher) => {
  w.on = 0;
  els.delete(w);
  link(w);
};
/**
 * Was something that `w` read written since, and after `since`? What an open batch wrote does not count yet, but a computed
 * value (without `on`) is always right. direct: do not ask computed values, `c` says that there are some.
 */
export const changed = (w: Watcher, since = 0, direct?: number): true | undefined => {
  const { l } = w;
  for (let i = 0; i < l.length; i += 3) {
    const from = l[i];
    if (from.t <= l[i + 2]) continue;
    if (direct && from.fn) l.c = 1;
    else if (from.v(l[i + 1]) > Math.max(l[i + 2], since) && !(w.on && waits(from.s))) return true;
  }
};
const waits = (s: any) => batches.lastIndexOf(s) >= ~-(s?.f || 1);
/** What `w` changed itself is no reason to run again. */
export const settle = (w: Watcher, only?: Set<Source>): void => {
  const { l } = w;
  for (let i = l.length; (i -= 3) >= 0; ) if (!only || only.has(l[i])) {
    const from = l[i], k = l[i + 1];
    if (!(from.t <= l[i + 2]) && from.v(k) > l[i + 2]) {
      // It did not look at the new value. An object can change inside, so `w` hears of all changes in that store. A symbol: a list has other rows.
      const v = typeof k === "symbol" ? l : from.fn ? from.r : from.o?.[k];
      if (Object(v) === v) stores([from], (s) => l.includes(s) || whole(w, s));
    }
    l[i + 2] = G.gen;
  }
};
/** All stores in a list of reads, also those behind computed values. */
const stores = (l: Log, fn: (s: StoreSource) => void, mark: any = {}): void => {
  let last;
  for (let i = 0; i < l.length; i += 3) {
    const from = l[i];
    if (!from.fn) {
      if (from.s !== last) fn((last = from.s));
    } else if (from.m !== mark) {
      from.m = mark;
      stores(from.l, fn, mark);
    }
  }
};
/** Runs a subscriber. If it changed what it read, it runs once more, and then waits for the next write. */
const run = (w: Watcher): void => {
  const at = G.gen;
  w.b = 1;
  try {
    w.f();
    if (w.on && G.gen !== at && changed(w)) {
      w.f();
      G.hint?.(w);
    }
  } finally {
    if (G.gen !== at) settle(w);
    w.b = 0;
    link(w);
  }
};
/** `w` hears of writes to all stores that it read from, and to no others. */
const link = (w: Watcher): void => {
  const { q } = w, now = (w.q = new Set<StoreSource>());
  if (w.on) stores(w.l, (s) => now.add(s) && s.w.add(w));
  q?.forEach((s) => now.has(s) || s.w.delete(w));
};
const wake = (n: Node, v: any, key?: PropertyKey, keys?: any): void => {
  const { s } = n, gen = (n.t = s.t = ++G.gen);
  if (key !== undefined) (n.k ||= {})[key] = gen;
  if (keys) (n.k ||= {})[KEYS] = gen;
  const copy = G.copies?.get(n.o);
  if (copy) {
    copy.old = 1;
    if (copy.up) G.round++;
  }
  // A store can be inside of another one. Who follows that one as a whole hears of it too.
  for (const r of lazy) {
    const all = r.deref();
    if (all !== s) lazy.delete(r);
    if (all && all !== s) {
      all.in = new WeakSet();
      add(all, all.x.o);
    }
  }
  const from = [s];
  if (s.in && typeof v === "object" && v) add(s, v);
  s.up?.forEach((r) => {
    const all = r.deref();
    if (!all) return s.up!.delete(r);
    if (typeof v === "object" && v) add(all, v);
    all.t = gen;
    from.push(all);
  });
  if (G.cur?.b && G.cur.a) [n, ...from].forEach((f) => (G.cur.own ||= new Set()).add(f)); // own: an element writes while it draws
  due();
  from.forEach((f) => batches.includes(f) || deliver(f, gen - 1, n));
};
/** Asks all elements soon, once for all that is written until then. */
export const due = () => {
  if (!els.size || G.due) return;
  G.due = 1;
  queueMicrotask(() => {
    G.due = 0;
    for (const w of els)
      try {
        if (w.on && !w.b && (w.o || changed(w))) w.f();
      } catch (e) {
        queueMicrotask(() => {
          throw e; // an error for the page, and the others still draw
        });
      }
  });
};
/**
 * Tells those who read from `s` something that was written after `since`. They run inside of the write. If one writes, others hear
 * of that before it goes on. Who reads it through a computed value comes last, and jods/history after all of them.
 */
export const deliver = (s: StoreSource, since?: number, n?: Node): void => {
  let error: any, failed;
  const each = (fns: Iterable<any> = [], fn = (f: any) => f()) => {
    for (const f of fns)
      try {
        fn(f);
      } catch (e) {
        failed ||= ((error = e), 1);
      }
  };
  const { f } = s; // f: a write by one of those who hear of another one. The step ends with the first one
  s.f = batches.length + 1;
  each(s.h);
  const late: Watcher[] = [];
  each(s.w, (w) => {
    if (w.b) return;
    const { l } = w;
    // It read a lot and is asked often. Then look first whether the object that was written is in there
    if (n && l[999] && (l.n = -~l.n!) > 9 && !l.i) {
      l.i = new Set(l);
      l.c = l.some((x: any) => x?.fn);
    }
    if ((!n || !l.i || l.i.has(n) || l.i.has(s)) && changed(w, since, 1)) run(w);
    else if (l.c) late.push(w);
  });
  each(late, (w) => (w.on && changed(w, since) ? run(w) : link(w)));
  if (!f) each(s.e);
  s.f = f;
  due();
  if (failed) throw error;
};
/** Is a batch open, of the store `x` or of any one? */
export const isOpen = (x?: any): boolean => (x ? waits(x[NODE].s) : batches.length > 0);
export const open = (x: any) => void batches.push(x[NODE].s);
/** Ends the batch that was opened last. */
export const close = () => {
  const s = batches.pop();
  if (s && !batches.includes(s)) deliver(s);
};

/** The same key twice in a row counts once. */
const read = (n: Node, k: PropertyKey) => {
  const { l } = G.cur;
  if (n.c === l) return;
  if (k === ALL) n.c = l;
  if (n.l !== l || n.j !== k) {
    n.l = l;
    n.j = k;
    if (k !== ALL && Array.isArray(n.o)) {
      n.v(k);
      (n.m ||= {})[k] = n.o[k as any];
    }
    l.push(n, k, G.gen);
  }
};

/** What one object of one store needs. It is also the handler of its proxy. */
class Node implements Source {
  declare o: any; // o: the object
  declare s: StoreSource;
  declare t: number;
  declare k: any; // k: when its keys were written. a: when all of them were. z: how many were deleted
  declare a?: number;
  declare z?: number;
  declare m: any; // m: of a list, what was at the places that someone read
  declare x: any; // x: its proxy
  declare l: any; // l, j: who read here last, and which key. See read()
  declare j?: PropertyKey;
  declare c?: any; // c: who read all of it last
  declare y?: number; // y: active sync() refcount
  constructor(o: any, s: StoreSource) {
    this.o = o;
    this.s = s;
    this.t = 0;
    this.x = new Proxy(o, this);
  }
  v(k: any) {
    // Of a list, sort() and the like move everything: is something else there now?
    if (this.m && k in this.m && !Object.is(this.m[k], this.o[k])) {
      this.m[k] = this.o[k];
      (this.k ||= {})[k] = this.t;
    }
    return k === ALL ? this.t : this.k?.[k] || this.a;
  }
  get(o: any, k: any, me: any): any {
    if (k === NODE) return this;
    if (this.s.x === this && k in api && !(k in o)) return (...args: any[]) => (api as any)[k](this.s, ...args);
    const v: any = Array.isArray(o) ? (o as any)[k] : Reflect.get(o, k, me); // me: for a getter
    if (typeof v === "function") {
      if (v[COMPUTED_SYMBOL]) return G.cur?.l.push(this, k, G.gen), v.call(this.s.x.x);
      if (Array.isArray(o) && mutators.includes(k))
        return (...args: any[]) => {
          args = args.map(raw);
          if (process.env.NODE_ENV !== "production") args.forEach((a, i) => (k === "splice" && i < 2) || typeof a === "function" || checkStoreStateSerializable(a, path(this.s, o, o.length + i), this.s));
          const out = v.apply(o, args);
          wake(this, args, undefined, 1);
          return out === o ? this.x : out;
        };
      // Someone goes through the list, for example with map() or for-of: one note for all of it
      if (G.cur && Array.isArray(o)) read(this, ALL);
      return v;
    }
    if (typeof k === "symbol") return v;
    if (G.cur) read(this, k);
    return this.s.wrap(v);
  }
  set(o: any, k: string, v: any) {
    v = raw(v);
    if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(v, path(this.s, o, k), this.s);
    const old = Object.getOwnPropertyDescriptor(o, k), size = o.length;
    const c = old?.value; // a computed value is read-only, unless it has a setter
    if (c?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) return !!c.set && (c.set.call(this.x, v), true);
    if (old && !old.get && !old.set && Object.is(c, v)) return true;
    if (old?.set) old.set.call(this.x, v); // it can write other keys too
    else if (!Reflect.set(o, k, v)) return false;
    wake(this, v, k, !old || o.length !== size);
    return true;
  }
  deleteProperty(o: any, k: string) {
    const had = Object.hasOwn(o, k);
    if (!Reflect.deleteProperty(o, k)) return false;
    if (had) {
      // The numbers of keys that are gone do not pile up. Once in a while, all who read here run once more.
      if ((this.z = (this.z || 0) + 1) > 999) {
        this.z = this.k = 0;
        this.a = G.gen + 1;
      }
      wake(this, 0, k, 1);
    }
    return true;
  }
  keys() {
    const l = G.cur?.l;
    if (l && l.k !== this) l.push((l.k = this), KEYS, G.gen);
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

/** From now on `s` hears of the stores inside of it. */
export const follow = (s: StoreSource) => s.r || lazy.add((s.r = new WeakRef(s)));
/** `w` hears of every change in the store. */
const whole = (w: Watcher, s: StoreSource, at = G.gen) => {
  follow(s);
  w.l.push(s, 0, at);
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
    const w: Watcher = { on: 1, b: 1, l: [], d: s, f() {
      const old = w.l, at = G.gen;
      watch(w, () => {
        fn();
        if (w.l.length) return;
        // It read nothing: what it read before still counts. Nothing before either: it wants to know about everything.
        if (!old.length) return whole(w, s, at);
        w.l = old;
        settle(w);
      });
    } };
    try {
      if (options?.skipInitialCall) whole(w, s);
      else w.f();
      settle(w); // what it writes in the first call does not call it again
    } catch (e) {
      w.on = 0;
      throw e;
    } finally {
      w.b = 0;
      link(w);
    }
    return () => stop(w);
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
  const nodes = new WeakMap<object, Node>(), s = { t: 0, w: new Set(), v: () => s.t, wrap(o: any) {
    o = raw(o);
    if (typeof o !== "object" || !o) return o;
    let n = nodes.get(o);
    if (!n) {
      if (o[NODE] || !isPlain(o)) return o;
      nodes.set(o, (n = new Node(o, s)));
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

/** A value made from others. It runs again only when it is read and something it read was written. */
export function computed<T, S = any>(fn: ComputeFunction<T>): ComputedValue<T, S> {
  const c: any = function (this: any, inst?: S) {
    const me = this !== undefined && this !== globalThis ? this : inst || c.me, w = G.cur, { b } = c;
    if (!b) c.me = me;
    try {
      // b: it is running and reads itself, maybe through others: json() inside of a computed value asks all of them.
      return b ? c.r : c.u();
    } finally {
      if (w) {
        if (w !== c) w.l.push(c, 0, G.gen);
        for (const run of b ? [b] : c.x || []) (w.l.o ||= new Set()).add(run);
      }
    }
  };
  c.fn = fn;
  c.l = [];
  // q: the last write it knows of. n: when its value was another one. by: the store it ran for. e: it threw, and r is the error.
  // x: it read these runs before they were done, so it counts only while they run.
  c.v = () => {
    if (c.b) return Infinity;
    try {
      c.u();
    } catch (e) {
      if (!c.e) throw e; // who reads it sees the error of `fn`
    }
    return c.n;
  };
  c.u = () => {
    if (c.x || c.by !== c.me || c.q !== G.gen) {
      const run: any = (c.b = { b: 1 }), was = c.r, threw = c.e;
      try {
        if (!c.n || c.by !== c.me || (c.x ? c.q !== G.gen || ![...c.x].some((r) => r.b) : changed(c))) {
          c.by = c.me;
          c.e = 0;
          try {
            c.r = watch(c, () => fn.call(c.me));
          } catch (e) {
            c.r = e;
            c.e = 1;
          }
          // It can give the same list, with something else in it, or throw a text that it returns later.
          if (!c.n || threw || c.e || Object(c.r) === c.r || !Object.is(was, c.r)) c.n = G.gen;
          c.x = c.l.o;
          c.x?.delete(run);
          if (!c.x?.size) c.x = 0;
        }
      } finally {
        c.b = run.b = 0;
      }
      c.q = G.gen;
    }
    if (c.e) throw c.r;
    return c.r;
  };
  Object.defineProperty(c, COMPUTED_SYMBOL, { value: true });
  return c;
}
