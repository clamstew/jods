// The whole store. README.md says how it works. Every key has the number of its last write. Every read is written down as
// [source, key, number of now]. Who read from it looks later if one of the keys has a higher number, and only then runs again.
import { checkStoreStateSerializable } from "./serializable";
import { COMPUTED_SYMBOL, type ComputedValue } from "../computed-value";
export * from "../computed-value"; // so that dist/engine.js has all of the core
import type { ComputeFunction } from "../../types";

/** [source, key, when], one after the other in one flat list. */
type Log = any[];

/** Someone who reads: a subscriber, an element, or a computed value while it runs. */
export interface Watcher {
  l: Log; // l: what it read
  f(): void; // f: runs when something it read was written
  on?: number; // on: it did not stop
  o?: any; // o: an element that draws in any case
  p?: any; // p: used by elements
  d?: StoreSource; // d: own store, a subscriber follows this one as a whole when it takes another store
  q?: Set<StoreSource>; // q: the stores that ask it
  m?: number; // m: what G.made was when they were looked up
  late?: boolean; // late: only in development, an element whose own update() can draw later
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
  h?: Set<() => void>; // h: history hook, runs when everybody heard of all that was written
  i?: Set<(n: any, key?: any, value?: any, gone?: boolean) => void>; // i: runs in the write, before the object of the node changes
  e?: Set<() => void>; // e: runs in the write, after it. For React: a field that gets its text later moves the caret
  up?: StoreSource; // up: it is inside of another store, or has that one inside. See top()
  in?: Set<WeakRef<StoreSource>>; // in: the stores that it was put into. ref: this one, for the `in` of others
  ref?: WeakRef<StoreSource>;
  born: number; // born: which of the stores is older?
  lazy?: number;
  turn?: (s: StoreSource) => any; // turn: jods/live. Gives an undo step of `s`, this one or one inside of it, for the turn that begins now
  wrap(o: any): any;
}

export const NODE: any = /*#__PURE__*/ Symbol.for("jods.n");
const ALL: any = /*#__PURE__*/ Symbol(), KEYS: any = /*#__PURE__*/ Symbol(); // ALL: everything in a list. KEYS: which keys an object has
export const isPlain = (v: any, p = Object.getPrototypeOf(v)) => Array.isArray(v) || !p || p === Object.prototype;
const nodeOf = (v: any): any => (typeof v === "object" && v ? v[NODE] : 0);
/** The store itself, when `v` is one. */
export const storeOf = (v: any): StoreSource | undefined => {
  const n = nodeOf(v);
  return n && n.s.x === n ? n.s : undefined;
};
/**
 * A store can be inside of another one. Then who follows the outer one as a whole, saves it or has undo for it, wants to
 * hear of both. So the two count as one from there on: they have one number, and the same listeners.
 */
export const top = (s: StoreSource): StoreSource => {
  while (s.up) s = s.up;
  return s;
};
/** Can this object not be changed in a store? It is frozen or sealed, or json() gave it out and will give it out again. */
const cold = (v: any): boolean => !Object.isExtensible(v) || !!G.copies?.get(v)?.out;
/** `v` is in `s` now, with all that is in it. seen: what was looked at. Gives `v`, or a copy if it is cold: what is in a store can be changed. */
export const contains = (s: StoreSource, v: any, seen?: Map<any, any>): any => {
  const n = nodeOf(v); // 0: there is nothing in it. undefined: it is new
  if (n && n.s.x !== n) return cold(n.o) ? contains(s, n.o, seen) : v; // Immer freezes the parts of a store that it did not change, too
  if (n) {
    let a: any = top(s), b: any = top(n.s);
    (n.s.in ||= new Set()).add((s.ref ||= new WeakRef(s)));
    if (a !== b) {
      // The older one stands for both. So one that lives long and is put into many others does not hold them, and top() stays short
      if (a.born > b.born) [a, b] = [b, a];
      b.up = a;
      a.t = Math.max(a.t, b.t);
      b.t = undefined; // changed() has to ask v() then
      for (const k of "whie") b[k]?.forEach((x: any) => (a[k] ||= new Set()).add(x) && x.q?.add(a)); // q: so that stop() finds it there
    }
  } else if (n === undefined && isPlain(v)) {
    const outer = !seen, from = v, list = Array.isArray(v), is = cold(v);
    seen ||= Object.assign(new Map(), { by: {} });
    const had = seen.get(v);
    if (had) return had;
    seen.set(v, (v = is ? (list ? [...v] : { ...v }) : v));
    if (is) (thawed ||= new WeakMap()).set(v, (seen as any).by);
    if (is && outer) (seen as any).by.of = new WeakMap([[v, from]]);
    let x, y;
    for (const k in v) if (typeof (x = list ? v[k as any] : valueAt(v, k)) === "object" && x && (y = contains(s, x, seen)) !== x) v[k] = y; // a getter does not run
  }
  return v;
};
/** For each copy that contains() made: what all copies of that time have in common. of: the outermost of them, with what was written, as long as nobody changed one of them. Weak, or one row would keep all rows that came with it. */
let thawed: WeakMap<object, any> | undefined;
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
export const untracked = <T>(fn: () => T): T => watch(0, fn);

/**
 * What all copies of this version on one page have in common, for example one by `import` and one by `require`:
 * cur: who reads now. gen: counts all writes. page: the elements on the page, like the readers of a store. dirty: the stores that were
 * written. due: 1 who listens will be asked soon, 2 is asked now. turn: how often that was done.
 * out: what is written now comes from outside. made: how often a computed value was made. deep: how many of them run now. loop: when one of them was read before it was done, all that ran since.
 * copies, round: for jods/json. round counts the writes to something inside of a copy.
 */
export const G: {
  cur: any;
  gen: number;
  turn: number;
  made: number;
  page: { w: Set<Watcher> };
  dirty: Set<any>;
  due?: number;
  q?: number; // q: queued microtask for flush()
  out?: (step: any, turn: any, steps: any[]) => any;
  deep?: number;
  loop?: any[];
  copies?: WeakMap<object, any>;
  round: number;
  hint?: (w: Watcher) => void; // hint: in development, a subscriber changes what it reads each time
  live?: { sent(ops: any[]): void; refused(ops: any[], now: (path: any[]) => any): void; twice(to: any, k: any, from: any): void }; // live: hints of jods/live in development
} = ((globalThis as any)[Symbol.for("jods.7")] ||= { cur: undefined, gen: 1, turn: 1, made: 1, page: { w: new Set() }, dirty: new Set(), round: 0 });
const { page, dirty } = G;
/** jods/json: the last copy of each object. A write marks it as old. */
export const copiesOf = () => (G.copies ||= new WeakMap());

/** Runs `fn` and writes down on `w` what it reads. Without `w` nothing is written down. */
let emptyLog: Log | 0; // emptyLog: cached empty read log reused when a watcher reads nothing
export const watch = <T>(w: Watcher | 0, fn: () => T): T => {
  const before = G.cur, old = w && w.l;
  let done;
  G.cur = w || null;
  if (w) {
    w.l = emptyLog || [];
    emptyLog = 0;
  }
  try {
    const out = fn();
    done = 1;
    return out;
  } finally {
    G.cur = before;
    // It failed, or read nothing, for example because of `if (paused) return`: it hears of everything in the stores that it read before
    if (w && !(done && (w.l[0] || (w as any).fn))) {
      if (done && (old as Log).length === 3 && (old as Log)[1] === 0 && !(old as Log)[0].fn) {
        emptyLog = w.l;
        (old as Log)[2] = G.gen;
        w.l = old as Log;
      } else stores(old as Log, (s) => whole(w, s));
    }
  }
};
export const stop = (w: Watcher, _?: any) => {
  w.on = 0;
  page.w.delete(w);
  link(w);
};
/** Was something that `w` read written since? */
export const changed = ({ l }: { l: Log }): true | undefined => {
  for (let i = 0; i < l.length; i += 3) {
    const s = l[i], k = l[i + 1], g = l[i + 2];
    if (!(s.t <= g) && ((s.t && k === 0) || s.v(k) > g)) return true;
  }
};
/** What it wrote itself is no reason to run again. */
const seen = (l: Log) => {
  for (let i = 2; i < l.length; i += 3) l[i] = G.gen;
};
/** All stores in a list of reads, also those behind computed values. */
const stores = (l: Log, fn: (s: StoreSource) => void, mark: any = {}): void => {
  for (let i = 0; i < l.length; i += 3) {
    const from = l[i];
    if (!from.fn) {
      if (from !== l[i - 3]) fn(top(from.s));
    } else if (from.m !== mark) {
      from.m = mark;
      stores(from.l, fn, mark);
    }
  }
};
/** `w` hears of writes to all stores that it read from, and to no others. */
export const link = (w: Watcher): void => {
  const { q, l } = w;
  let i = 0;
  if (w.on && q?.size === 1)
    for (let x; i < l.length && !(x = l[i]).fn && ((i && x === l[i - 3]) || q.has(top(x.s))); i += 3);
  if (!i || i < l.length) {
    const now = (w.q = new Set<StoreSource>());
    if (w.on) stores(l, (s) => now.add(s) && s.w.add(w));
    q?.forEach((s) => now.has(s) || s.w.delete(w));
  }
  w.m = G.made;
};
/** Before each write to the object of `n`: of this key, or of all of a list. gone: it is deleted. */
export const note = (n: any, key?: PropertyKey, value?: any, gone?: boolean) => {
  const i = top(n.s).i; // i: history hook, runs before the object of the node changes
  if (i) i.forEach((f) => f(n, key, value, gone));
};
/** Asks all who listen, once, when the code that writes now is done. */
export const due = (s: any = page) => {
  dirty.add(s);
  if (G.due) return;
  G.due = 1;
  if (!G.q) {
    G.q = 1;
    queueMicrotask(() => {
      G.q = 0;
      flush();
    });
  }
};
/**
 * Asks all who listen now: subscribers, then elements, then undo and sync, until nothing is written any more. It happens by
 * itself when the code that writes is done, so this is for code that wants to see at once what comes of it, for example a test.
 */
const one: StoreSource[] = [0 as any]; // one: reusable 1-element array for single-dirty-store flush
export const flush = (): void => {
  if (G.due! > 1 || !dirty.size) return;
  try {
    let heard: Set<StoreSource> | undefined;
    // Two that answer each other for ever are not asked any more after a while. The others still are.
    for (let left = 99; dirty.size && left > -9; left--) {
      G.due = 2;
      if (!left) console.error("[jods] Subscribers answer each other again and again.");
      let now: StoreSource[] = one;
      if (dirty.size > 1) now = [...dirty];
      else for (one[0] of dirty) break;
      dirty.clear();
      for (const s of now) {
        if (left > 0) each(s.w, ask);
        if (s.h) (heard ||= new Set()).add(s);
      }
      if (!dirty.size) each(page.w, ask);
      // Here outside() may be used
      if (!dirty.size && heard) {
        G.due = 1;
        for (const s of heard) each(s.h, (f) => f());
      }
    }
  } finally {
    one[0] = 0 as any;
    dirty.clear();
    G.due = 0;
    G.turn++;
  }
};
/**
 * What `fn` writes comes from outside, for example from a server or another tab. So it is no undo step, and nobody
 * sends it back there. What subscribers write in answer to it follows from it, so that is none either. `out` hears of each
 * undo step that there is, and of what was written. If it says false, that step is no more.
 */
export const outside = (fn: () => void, out: (step: any, turn: any, steps: any[]) => any = () => {}): void => {
  flush();
  const before = G.out;
  G.out = out;
  try {
    fn();
    flush();
    // A subscriber loads it, so they are asked already, and will be again. But undo has to hear of this now, as long as `out` is there
    if (G.due) for (const s of dirty) each(s.h, (f) => f());
  } finally {
    G.out = before;
  }
};
/** An error in one of them is no reason not to ask the others. */
const each = (all: Set<any> | undefined, fn: (x: any) => void) => {
  if (all) for (const x of all) try { fn(x); } catch (e) { console.error(e); }
};
const ask = (w: Watcher): void => {
  try {
    // It can change what it read. Then it runs once more, and waits for the next write.
    for (let n = 2, g = 0; w.o || (G.gen !== g && changed(w)); )
      if (n--) {
        g = G.gen;
        w.f();
      }
      else {
        G.hint?.(w); // this file has one build. The hint comes with the one for development
        w.o = 0;
        seen(w.l);
      }
  } finally {
    // It ran, or a computed value did: that one can read from another store now, and still give the same
    if (w.q && w.m !== G.made) link(w);
  }
};

/** The same key twice in a row counts once. */
const read = (n: Node, k: PropertyKey) => {
  const { l } = G.cur;
  if (Array.isArray(n.o)) k = ALL;
  if (n.l !== l || n.j !== k) {
    n.l = l;
    n.j = k;
    if (l.push(n, k, G.gen) > (l.max || 3e4)) tidy(l);
  }
};
/** Two loops, one in the other, read the same keys again and again: 2,000 rows made a list of 128 MB. Each key stays once, with its first number. */
export const tidy = (l: any): void => {
  const seen = new Map<any, Set<any>>();
  let n = 0;
  for (let i = 0; i < l.length; i += 3) {
    const keys = seen.get(l[i]) || new Set(), k = l[i + 1];
    if (keys.has(k)) continue;
    seen.set(l[i], keys.add(k));
    l[n++] = l[i];
    l[n++] = k;
    l[n++] = l[i + 2];
  }
  l.length = n;
  l.max = n + 3e4 + n;
};

/** What one object of one store needs. It is also the handler of its proxy. */
// g: getter, 1 when o has an own getter or setter
class Node implements Source {
  declare o: any; // o: the object
  declare s: StoreSource;
  declare t: number;
  declare k: any; // k: when its keys were written. a: when all of them were
  declare a?: number;
  declare z?: number; // z: how many keys were deleted
  declare x: any; // x: its proxy
  declare l: any; // l, j: who read here last, and which key. See read()
  declare j?: PropertyKey;
  declare g?: number;
  constructor(o: any, s: StoreSource) {
    this.o = o;
    this.s = s;
    this.t = 0;
    this.x = new Proxy(o, this);
    for (const key of Reflect.ownKeys(o)) if (!("value" in Object.getOwnPropertyDescriptor(o, key)!)) this.g = 1;
  }
  /** Who read `key` is asked again. Without a key everything in it can be new. keys: this one was not there before, or it is gone. */
  wake(key?: PropertyKey, keys?: boolean): void {
    const s = top(this.s), gen = (this.t = s.t = ++G.gen);
    if (key !== undefined) {
      this.k ||= { __proto__: null };
      this.k[key] = gen;
      if (keys) this.k[KEYS] = gen;
    } else {
      this.k = 0;
      this.a = gen;
    }
    const copy = G.copies?.get(this.o), frozen = thawed?.get(this.o);
    if (frozen) frozen.of = undefined;
    if (copy) {
      copy.old = 1;
      if (copy.up) G.round++;
    }
    due(s);
    s.e?.forEach((f) => f());
  }
  v(k: any) {
    return k === ALL ? this.t : this.k?.[k] || this.a;
  }
  get(o: any, k: any, me: any): any {
    if (this.s.lazy) ready(this.s);
    if (k === NODE) return this;
    if (k === "toJSON" && this.s.x === this && !(k in o)) return () => stateOf(this.s); // JSON.stringify(store) asks for it
    const v: any = Array.isArray(o) || (!this.g && Object.hasOwn(o, k)) ? o[k] : Reflect.get(o, k, me); // me: for a getter
    if (typeof v === "function") {
      if (v[COMPUTED_SYMBOL]) return G.cur?.l.push(this, k, G.gen), v.call(this.s.x.x);
      if (Array.isArray(o) && mutators.includes(k))
        return (...args: any[]) => {
          // Who compares two rows sees them as everywhere else: a computed value is its result, and `===` works
          args = args.map((a) => k === "sort" && a ? (x: any, y: any) => a(this.s.wrap(x), this.s.wrap(y)) : contains(this.s, raw(a)));
          if (process.env.NODE_ENV !== "production") args.forEach((a, i) => (k === "splice" && i < 2) || typeof a === "function" || checkStoreStateSerializable(a, path(this.s, o, o.length + i), this.s));
          note(this, undefined, args);
          const out = v.apply(o, args);
          this.wake();
          return this.s.wrap(out); // what pop(), shift() and splice() take out is often changed and put back
        };
      // It looks in the objects themselves: a row from useJods() is found too, and through the proxies each look would take 20 times as long
      if (Array.isArray(o) && /ndexOf|includes/.test(String(k))) return (x: any, ...more: any[]) => {
        if (G.cur) read(this, k);
        return v.call(o.map((y, i) => raw(typeof y === "function" ? this.x[i] : y)), raw(x), ...more);
      };
      if (G.cur && Object.hasOwn(o, k)) read(this, k);
      return v;
    }
    // A Symbol key of the app is not reactive, see set(). But who reads one did read something. The built-in ones are called "Symbol.…"
    if (typeof k === "symbol") return k.description?.[6] !== "." && G.cur?.l.push(this, k, G.gen), v;
    if (G.cur) read(this, k);
    return this.s.wrap(v);
  }
  set(o: any, k: string, v: any) {
    if (this.s.lazy) ready(this.s);
    if (typeof k === "symbol") return Reflect.set(o, k, v); // a Symbol key is not in JSON. So nobody hears of it, and it is not saved, sent or taken back
    const from = raw(v);
    // Own data, no accessors: skip the descriptor. __proto__ stays on Reflect.set.
    const fast = !this.g && k !== "__proto__" && Object.hasOwn(o, k);
    const old = fast ? undefined : Object.getOwnPropertyDescriptor(o, k), c = fast ? o[k] : old?.value;
    if (from && thawed?.get(c)?.of?.get(c) === from) return true; // the same frozen object again
    v = contains(this.s, from);
    if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(v, path(this.s, o, k), this.s);
    // c: a computed value is read-only, unless it has a setter
    if (c?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) return !!c.set && (c.set.call(this.x, v), true);
    if ((fast || (old && !old.get && !old.set)) && Object.is(c, v)) return true;
    if (old?.get || old?.set) this.g = 1;
    note(this, k, v);
    if (old?.set) old.set.call(this.x, v); // it can write other keys too
    else if (fast) o[k] = v;
    else if (!Reflect.set(o, k, v)) return false;
    this.wake(k, !fast && !old);
    return true;
  }
  defineProperty(o: any, k: PropertyKey, d: PropertyDescriptor) {
    if (d.get || d.set) this.g = 1;
    return Reflect.defineProperty(o, k, d);
  }
  deleteProperty(o: any, k: string) {
    if (this.s.lazy) ready(this.s);
    const had = typeof k !== "symbol" && Object.hasOwn(o, k);
    if (had) note(this, k, undefined, true);
    if (!Reflect.deleteProperty(o, k)) return false;
    // The numbers of keys that are gone do not pile up: once in a while everything in it counts as new
    if (had) this.wake((this.z = -~this.z!) % 999 ? k : undefined, true);
    return true;
  }
  has(o: any, k: PropertyKey) {
    if (this.s.lazy) ready(this.s);
    if (G.cur) read(this, k);
    return k in o;
  }
  getOwnPropertyDescriptor(o: any, k: PropertyKey) {
    if (this.s.lazy) ready(this.s);
    if (G.cur) read(this, KEYS); // Object.keys() asks for each key
    return Reflect.getOwnPropertyDescriptor(o, k);
  }
  ownKeys(o: any) {
    if (this.s.lazy) ready(this.s);
    if (G.cur) read(this, KEYS);
    return Reflect.ownKeys(o);
  }
}
/** The first use of a store inspects its initial state. */
const ready = (s: StoreSource) => {
  s.lazy = 0;
  contains(s, s.x.o);
};
const mutators = ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"];

/** `w` hears of every change in the store. */
const whole = (w: Watcher, s?: StoreSource) => void (s && w.l.push(s, 0, G.gen));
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
/** The root object of a store as a copy. Who asks for it hears of every change. */
export const stateOf = (s: StoreSource) => (G.cur && whole(G.cur, followed(G.cur, s)), { ...s.x.o });
/** What onUpdate() does. */
export const subscribe = (s: StoreSource | undefined, fn: () => void, quiet?: boolean): any => {
  const w: Watcher = { l: [], d: s, f() {
    const old = w.l;
    watch(w, fn);
    if (w.l !== old) {
      w.m = 0;
      if (!w.l.length) whole(w, s); // it read nothing: it wants to know about everything
    }
  } };
  if (quiet) whole(w, s);
  else {
    w.f();
    seen(w.l); // what the first run wrote itself is already seen, as settle() did in 6.x
  }
  w.on = 1;
  link(w);
  // It can stop itself, and what it read was written by then
  const off: any = () => stop(w, (w.f = () => {}));
  if (Symbol.dispose) off[Symbol.dispose] = off; // using off = onUpdate(…): it ends with the block
  return off;
};
/** Writes what is different in `part`. A computed value stays, unless `part` has another one for it. */
export const assign = (store: any, part: any): void => {
  const o = bare(store);
  for (const k of Object.keys(part)) {
    const v = part[k], old = o[k];
    if (old?.[COMPUTED_SYMBOL] ? v?.[COMPUTED_SYMBOL] : !(k in o && Object.is(old, v))) store[k] = v;
  }
};

let count = 0;
export function createStore(initial: any): any {
  if (process.env.NODE_ENV !== "production") checkStoreStateSerializable(initial);
  const nodes = new WeakMap<object, Node>(), s = { t: 0, born: ++count, lazy: 1, w: new Set(), v: () => top(s).t, wrap(o: any) {
    o = raw(o);
    let n = nodeOf(o);
    if (n !== undefined || !isPlain(o)) return o; // 0: it is no object. Or it is a store
    n = nodes.get(o);
    if (!n) nodes.set(o, (n = new Node(o, s)));
    return n.x;
  } } as unknown as StoreSource;
  s.s = s;
  const all: any = Object.getOwnPropertyDescriptors(initial);
  // A `get` is a computed value that keeps no result. So JSON, undo and what loads data leave it alone.
  for (const k in all) {
    const { get, set, enumerable, value } = all[k];
    if (get || !set) all[k] = { value: get ? Object.assign(function (this: any) { return get.call(this); }, { [COMPUTED_SYMBOL]: true, set }) : value, enumerable, configurable: true, writable: true }; // `initial` can be frozen
  }
  s.x = new Node(Object.defineProperties({}, all), s);
  nodes.set(s.x.o, s.x);
  return s.x.x;
}

/** A value made from others. It runs again only when it is read and something it read was written. */
export function computed<T, S = any>(fn: ComputeFunction<T>): ComputedValue<T, S> {
  const c: any = function (this: any, inst?: S) {
    const me = this !== undefined && this !== globalThis ? this : Object(inst) === inst ? inst : c.me, w = G.cur;
    // It is a key of two stores: each has a value of its own, or a reader of one would miss changes.
    if (c.me && me !== c.me) {
      let own = (c.own ||= new WeakMap()).get(me);
      if (!own) c.own.set(me, (own = computed(fn)));
      return own.call(me);
    }
    if (w && w !== c) w.l.push(c, 0, G.gen);
    if (c.b) return (G.loop ||= []), c.r; // it reads itself, maybe through others: the value from before
    c.me = me;
    return c.u();
  };
  c.fn = fn;
  c.l = [];
  // q: the last write it knows of. n: when its value was another one. by: the store it ran for. e: it threw, and r is the error.
  // x: it read these runs before they were done, so it counts only while they run.
  c.v = () => {
    if (c.b) return (G.loop ||= []), c.n;
    try {
      c.u();
    } catch (e) {
      if (!c.e) throw e; // who reads it sees the error of `fn`
    }
    return c.n;
  };
  c.u = () => {
    if (c.by !== c.me || c.q !== G.gen) {
      c.b = 1; // b: it runs, or looks if it has to
      G.deep = -~G.deep!;
      try {
        if (!c.n || c.by !== c.me || changed(c)) {
          const was = c.r, threw = c.e;
          G.made++;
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
        }
        c.q = G.gen;
      } finally {
        // Also when thousands of them read each other and the stack is full. Or they would give the old value for ever, without an error
        c.b = 0;
        G.loop?.push(c);
        if (!--G.deep) {
          // What was made of a value that was not done yet is made again when somebody asks
          G.loop?.forEach((x) => x === c || (x.n = x.q = 0));
          G.loop = undefined;
        }
      }
    }
    if (c.e) throw c.r;
    return c.r;
  };
  Object.defineProperty(c, COMPUTED_SYMBOL, { value: true });
  return c;
}
