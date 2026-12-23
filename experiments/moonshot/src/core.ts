/**
 * Moonshot core: versions, not subscriptions.
 *
 * The store is the user's own plain objects, changed in place. Each object
 * gets one integer version that goes up when it is written. Anything that
 * reads (a computed, an effect, a component, one row of a list) remembers
 * the objects it read and their versions, and is out of date when one of
 * those integers has moved. Nothing subscribes to anything, so there is
 * nothing to unsubscribe and nothing to leak.
 *
 * A write also produces one record (an Op) that names the object itself,
 * not a path. Undo, saving and sync read those records.
 */

export const RAW = Symbol("jods.raw");

/** One write. `node.raw` is the object that changed. */
export type Op = SetOp | SpliceOp;
export interface SetOp {
  node: Node;
  key: PropertyKey;
  /** The key existed before / exists after. */
  had: boolean;
  has: boolean;
  before: unknown;
  after: unknown;
  at?: undefined;
  origin: string | undefined;
  /** Internal: versions before the write, to put back if the batch fails. */
  pv: number;
  pc?: number;
  /** For a delete: where the key was among the object's keys. */
  pos?: number;
}
export interface SpliceOp {
  node: Node;
  at: number;
  del: unknown[];
  ins: unknown[];
  key?: undefined;
  origin: string | undefined;
  pv: number;
  pc?: undefined;
}
export type Listener = (ops: Op[]) => void;

const hasOwn = Object.prototype.hasOwnProperty;
/**
 * Each object in a store carries its node under this symbol. A WeakMap
 * would keep the objects clean, but adding 1,000 fresh objects to one
 * costs about 0.8 ms, which was a fifth of the first render of 1,000 rows.
 * Objects that cannot take a new key (frozen ones) go in the WeakMap.
 */
const NODE = Symbol("jods.node");
const frozen = new WeakMap<object, Node>();
function find(v: any): Node | undefined {
  const n = v[NODE];
  if (n !== undefined && n.raw === v) return n; // n.raw !== v: the key was copied by a spread
  return Object.isExtensible(v) ? undefined : frozen.get(v);
}

let epoch = 1; // goes up on every write; versions are epoch values
let stamp = 0; // one id per tracked run, to record each object once
let depth = 0; // batch depth
let ctx: Scope | null = null; // who is reading right now
let log: Op[] = []; // records of the batch in progress
let origin: string | undefined; // tag for writes made by undo, sync, load
let busy = false; // listeners and effects are running
let again = false; // a write happened while busy
let queued = false; // a microtask for views is waiting
const effects = new Set<Effect>();
const views = new Set<{ refresh(): void }>();

/* ------------------------------------------------------------------ */
/* Reading: scopes remember (cell, version) pairs                      */
/* ------------------------------------------------------------------ */

interface Cell {
  v: number;
  seen: number;
  /** A hint: the one reader of this cell, or MANY. See tick(). */
  o: any;
  fn?: unknown;
  ver?(): number;
}

/** A reader. `d` holds cell, version, cell, version, ... */
export class Scope {
  d: any[] = [];
  id = 0;
  /** What this scope is, for the error when it writes. "" allows writes. */
  ro = "";
  /** Who to wake when this is out of date: something with wake(), or a Computed. */
  own: any = null;
  /** Set when the reader is thrown away, so its cells can get a new single reader. */
  gone = false;
}

const MANY = { gone: false };
const CAP = 64;
let dirty: Cell[] = []; // cells written since views last looked
let edirty: Cell[] = []; // cells written since effects last ran

function mark(c: Cell): void {
  if (views.size > 0 && dirty.length <= CAP) dirty.push(c);
  if (effects.size > 0 && edirty.length <= CAP) edirty.push(c);
}

function dep(c: Cell): void {
  const s = ctx!;
  if (c.seen !== s.id) {
    c.seen = s.id;
    s.d.push(c, c.v);
    if (c.o !== s) c.o = c.o === null || c.o.gone ? s : MANY;
  }
}

/** Say that `who` (something with wake()) reads `x` without going through a Scope. */
export function claim(x: Node, who: { own: any; gone: boolean }): void {
  if (x.o !== who) x.o = x.o === null || x.o.gone ? who : MANY;
}

/** Run `fn` and record what it reads into `s`. */
export function run<A, B, R>(s: Scope, fn: (a: A, b: B) => R, a?: A, b?: B): R {
  const prev = ctx;
  ctx = s;
  s.d.length = 0;
  s.id = ++stamp;
  try {
    return fn(a as A, b as B);
  } finally {
    ctx = prev;
  }
}

/** Run `fn` without recording reads. */
export function untracked<R>(fn: () => R): R {
  const prev = ctx;
  ctx = null;
  try {
    return fn();
  } finally {
    ctx = prev;
  }
}

/** True when something `s` read has been written since. */
export function stale(s: Scope): boolean {
  const d = s.d;
  for (let i = 0; i < d.length; i += 2) {
    const c = d[i];
    if ((c.fn !== undefined ? c.ver() : c.v) !== d[i + 1]) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Nodes: one per object, and it is also the Proxy handler             */
/* ------------------------------------------------------------------ */

function fail(msg: string): never {
  throw new Error("[jods] " + msg);
}

function guard(): void {
  if (ctx !== null && ctx.ro)
    fail(
      `A ${ctx.ro} must not write to a store. Move the write into an event handler or an effect().`
    );
}

/** Take a value that is about to be stored: unwrap proxies, refuse traps. */
function adopt(v: any, root: Root): any {
  if (v === null || typeof v !== "object") return v;
  const r = v[RAW];
  if (r !== undefined) v = r;
  const n = find(v);
  if (n !== undefined) {
    if (n === n.root)
      fail("A store cannot be put inside a store. Put json(other) or a plain object in.");
    n.root = root;
  } else if (
    v instanceof Map ||
    v instanceof Set ||
    v instanceof WeakMap ||
    v instanceof WeakSet
  )
    fail(
      `${v.constructor.name} values are not tracked. Use a plain object or an array instead.`
    );
  return v;
}

function wrap(v: any, root: Root): any {
  const n = v[NODE];
  return n !== undefined && n.raw === v ? n.proxy : make(v, root);
}

function make(v: any, root: Root): any {
  if (!Object.isExtensible(v)) {
    const n = frozen.get(v);
    if (n !== undefined) return n.proxy;
  }
  if (Array.isArray(v)) return new ArrayNode(v, root).proxy;
  const p = Object.getPrototypeOf(v);
  if (p === Object.prototype || p === null) return new Node(v, root).proxy;
  if (v instanceof Computed) return v.read(root.proxy);
  return v; // Date, class instance, DOM node: an opaque value
}

export class Node {
  v = 0;
  seen = 0;
  o: any = null;
  raw: any;
  root: Root;
  proxy: any;

  constructor(raw: object, root: Root | null) {
    this.raw = raw;
    this.root = root || (this as unknown as Root);
    this.proxy = new Proxy(raw, this as ProxyHandler<object>);
    if (Object.isExtensible(raw)) (raw as any)[NODE] = this;
    else frozen.set(raw, this);
  }

  /** Mark key `k` as written. `shape` is true when a key came or went. */
  touch(_k: PropertyKey, _shape: boolean): void {
    this.v = ++epoch;
    mark(this);
  }

  get(t: any, k: PropertyKey): any {
    if (k === RAW) return t;
    if (ctx !== null) dep(this);
    const v = t[k];
    return v !== null && typeof v === "object" ? wrap(v, this.root) : v;
  }

  has(t: any, k: PropertyKey): boolean {
    if (ctx !== null) dep(this);
    return k in t;
  }

  ownKeys(t: any): (string | symbol)[] {
    if (ctx !== null) dep(this);
    const keys = Reflect.ownKeys(t);
    const i = keys.lastIndexOf(NODE);
    if (i >= 0) keys.splice(i, 1);
    return keys;
  }

  preventExtensions(): boolean {
    return fail("Objects in a store cannot be frozen or sealed. Freeze a copy: Object.freeze(json(x)).");
  }

  set(t: any, k: PropertyKey, val: any): boolean {
    guard();
    const before = t[k];
    const had = before !== undefined || hasOwn.call(t, k);
    if (before instanceof Computed && !(val instanceof Computed))
      fail(
        `"${String(k)}" is computed, so it cannot be assigned. Change what it reads instead.`
      );
    val = adopt(val, this.root);
    if (had && (val === before || (val !== val && before !== before))) return true;
    t[k] = val;
    this.wrote(k, had, true, before, val);
    return true;
  }

  deleteProperty(t: any, k: PropertyKey): boolean {
    guard();
    if (!hasOwn.call(t, k)) return true;
    const before = t[k];
    const logging = depth > 0 || this.root.ls.length > 0;
    const pos = logging ? Object.keys(t).indexOf(k as string) : -1;
    delete t[k];
    this.wrote(k, true, false, before, undefined, pos);
    return true;
  }

  defineProperty(_t: any, k: PropertyKey): boolean {
    return fail(
      `Object.defineProperty("${String(k)}") is not tracked. Assign the value instead.`
    );
  }

  /** Put versions back after a failed batch, so readers from before it stay current. */
  untouch(_k: PropertyKey, pv: number, _pc: number | undefined): void {
    this.v = pv;
  }

  wrote(k: PropertyKey, had: boolean, has: boolean, before: unknown, after: unknown, pos?: number): void {
    if (depth > 0 || this.root.ls.length > 0)
      log.push({ node: this, key: k, had, has, before, after, origin, pv: this.v, pc: this.pc(k), pos });
    this.touch(k, had !== has);
    if (depth === 0) flush();
  }

  pc(_k: PropertyKey): number | undefined {
    return undefined;
  }
}

/**
 * The top of a store. Its keys are tracked one by one (a reader of
 * `s.count` does not care about `s.draft`); every object below is tracked
 * as a whole.
 */
export class Root extends Node {
  cells: Record<PropertyKey, Cell> = Object.create(null);
  ls: Listener[] = [];

  cell(k: PropertyKey): Cell {
    return this.cells[k] || (this.cells[k] = { v: 0, seen: 0, o: null });
  }

  touch(k: PropertyKey, shape: boolean): void {
    const c = this.cells[k];
    ++epoch;
    if (c !== undefined) ((c.v = epoch), mark(c));
    if (shape) ((this.v = epoch), mark(this));
  }

  pc(k: PropertyKey): number | undefined {
    const c = this.cells[k];
    return c && c.v;
  }

  untouch(k: PropertyKey, pv: number, pc: number | undefined): void {
    this.v = pv;
    const c = this.cells[k];
    if (c !== undefined) c.v = pc === undefined ? ++epoch : pc;
  }

  get(t: any, k: PropertyKey): any {
    if (k === RAW) return t;
    if (ctx !== null) dep(this.cell(k));
    const v = t[k];
    return v !== null && typeof v === "object" ? wrap(v, this) : v;
  }

  has(t: any, k: PropertyKey): boolean {
    if (ctx !== null) dep(this.cell(k));
    return k in t;
  }
}

/* ------------------------------------------------------------------ */
/* Arrays                                                              */
/* ------------------------------------------------------------------ */

function index(k: PropertyKey): number {
  if (typeof k !== "string") return -1;
  const i = +k;
  return i >>> 0 === i && String(i) === k ? i : -1;
}

const HOLES =
  "Arrays cannot have holes. Use push() to add and splice(i, 1) to remove.";

function nodeOf(proxy: any): ArrayNode {
  return proxy[RAW][NODE] as ArrayNode;
}

/** The one place a list changes length or order. */
function splice(n: ArrayNode, at: number, dc: number, ins: any[]): any[] {
  guard();
  const raw = n.raw as any[];
  for (let i = 0; i < ins.length; i++) ins[i] = adopt(ins[i], n.root);
  let del: any[];
  if (dc === 0 && at === raw.length) {
    for (let i = 0; i < ins.length; i++) raw.push(ins[i]);
    del = [];
  } else if (ins.length < 5e4) del = raw.splice(at, dc, ...ins);
  else {
    const tail = raw.splice(at);
    del = tail.splice(0, dc);
    for (const x of ins) raw.push(x);
    for (const x of tail) raw.push(x);
  }
  if (del.length === 0 && ins.length === 0) return del;
  if (depth > 0 || n.root.ls.length > 0)
    log.push({ node: n, at, del, ins: ins.slice(), origin, pv: n.v });
  n.touch("length", true);
  if (depth === 0) flush();
  return del;
}

/** sort, reverse, fill, copyWithin: run on the plain array, record once. */
function rewrite(n: ArrayNode, f: (raw: any[]) => void): void {
  guard();
  const raw = n.raw as any[];
  const before = raw.slice();
  try {
    f(raw);
  } catch (e) {
    for (let i = 0; i < before.length; i++) raw[i] = before[i];
    throw e;
  }
  let i = 0;
  while (i < raw.length && raw[i] === before[i]) i++;
  if (i === raw.length) return;
  for (; i < raw.length; i++) raw[i] = adopt(raw[i], n.root);
  if (depth > 0 || n.root.ls.length > 0)
    log.push({ node: n, at: 0, del: before, ins: raw.slice(), origin, pv: n.v });
  n.touch("length", true);
  if (depth === 0) flush();
}

const w = (root: Root) => (x: any) =>
  x !== null && typeof x === "object" ? wrap(x, root) : x;

const M: Record<PropertyKey, Function> = Object.create(null);
M.push = function (this: any, ...xs: any[]) {
  const n = nodeOf(this);
  splice(n, n.raw.length, 0, xs);
  return n.raw.length;
};
M.unshift = function (this: any, ...xs: any[]) {
  const n = nodeOf(this);
  splice(n, 0, 0, xs);
  return n.raw.length;
};
M.pop = function (this: any) {
  const n = nodeOf(this);
  const len = n.raw.length;
  return len ? w(n.root)(splice(n, len - 1, 1, [])[0]) : undefined;
};
M.shift = function (this: any) {
  const n = nodeOf(this);
  return n.raw.length ? w(n.root)(splice(n, 0, 1, [])[0]) : undefined;
};
M.splice = function (this: any, start?: number, dc?: number, ...xs: any[]) {
  const n = nodeOf(this);
  const len = n.raw.length;
  let at = Math.trunc(Number(start) || 0);
  at = at < 0 ? Math.max(len + at, 0) : Math.min(at, len);
  const c =
    arguments.length === 0
      ? 0
      : arguments.length === 1
        ? len - at
        : Math.min(Math.max(Math.trunc(Number(dc) || 0), 0), len - at);
  return splice(n, at, c, xs).map(w(n.root));
};
M.sort = function (this: any, cmp?: (a: any, b: any) => number) {
  const n = nodeOf(this);
  const f = w(n.root);
  rewrite(n, (raw) => raw.sort(cmp && ((a, b) => cmp(f(a), f(b)))));
  return this;
};
for (const name of ["reverse", "fill", "copyWithin"] as const)
  M[name] = function (this: any, ...args: any[]) {
    rewrite(nodeOf(this), (raw) => (raw as any)[name](...args));
    return this;
  };
// Readers that take a callback run on the plain array, so a loop over
// 10,000 rows enters the Proxy once, not 10,000 times.
for (const name of [
  "map", "filter", "find", "findIndex", "findLast", "findLastIndex", "some",
  "every", "forEach", "flatMap",
] as const)
  M[name] = function (this: any, fn: Function, thisArg?: any) {
    const n = nodeOf(this);
    if (ctx !== null) dep(n);
    const f = w(n.root);
    const out = (n.raw as any)[name]((x: any, i: number) =>
      fn.call(thisArg, f(x), i, this)
    );
    return name === "filter"
      ? out.map(f)
      : name === "find" || name === "findLast"
        ? f(out)
        : out;
  };
for (const name of ["reduce", "reduceRight"] as const)
  M[name] = function (this: any, fn: Function, ...init: any[]) {
    const n = nodeOf(this);
    if (ctx !== null) dep(n);
    const f = w(n.root);
    return (n.raw.map(f) as any)[name](
      (a: any, x: any, i: number) => fn(a, x, i, this),
      ...init
    );
  };
for (const name of ["indexOf", "lastIndexOf", "includes"] as const)
  M[name] = function (this: any, x: any, ...rest: any[]) {
    const n = nodeOf(this);
    if (ctx !== null) dep(n);
    const r = x !== null && typeof x === "object" ? x[RAW] : undefined;
    return (n.raw as any)[name](r !== undefined ? r : x, ...rest);
  };

export class ArrayNode extends Node {
  get(t: any, k: PropertyKey): any {
    if (k === RAW) return t;
    const m = M[k];
    if (m !== undefined) return m;
    if (ctx !== null) dep(this);
    const v = t[k];
    return v !== null && typeof v === "object" ? wrap(v, this.root) : v;
  }

  set(t: any, k: PropertyKey, val: any): boolean {
    const len = t.length;
    if (k === "length") {
      if (val > len) fail(HOLES);
      if (val < len) splice(this, val, len - val, []);
      return true;
    }
    const i = index(k);
    if (i < 0)
      fail(`Arrays hold items only; cannot set "${String(k)}" on an array.`);
    if (i > len) fail(HOLES);
    if (i === len) {
      splice(this, i, 0, [val]);
      return true;
    }
    return super.set(t, k, val);
  }

  deleteProperty(_t: any, k: PropertyKey): boolean {
    return fail(
      `delete list[${String(k)}] would leave a hole. Use list.splice(${String(k)}, 1).`
    );
  }
}

/* ------------------------------------------------------------------ */
/* Computed: checked when read, never subscribed                       */
/* ------------------------------------------------------------------ */

export class Computed<T = unknown> {
  fn: (s: any) => T;
  v = 0;
  seen = 0;
  o: any = null;
  val: T | undefined;
  at = 0; // epoch when it was last found up to date
  s = new Scope();
  on = false;
  arg: any; // the store it lives in

  constructor(fn: (s: any) => T) {
    this.fn = fn;
    this.s.ro = "computed()";
    this.s.own = this;
  }

  ver(): number {
    if (this.at !== epoch) {
      if (this.v === 0 || stale(this.s)) {
        if (this.on) fail("A computed() reads itself.");
        this.on = true;
        try {
          const next = run(this.s, this.fn, this.arg);
          if (this.v === 0 || !Object.is(next, this.val)) {
            this.val = next;
            this.v++;
          }
        } finally {
          this.on = false;
        }
      }
      this.at = epoch;
    }
    return this.v;
  }

  read(arg?: any): T {
    if (arg !== undefined) this.arg = arg;
    this.ver();
    if (ctx !== null) dep(this);
    return this.val as T;
  }

  get value(): T {
    return this.read();
  }
}

/**
 * A value worked out from the store. Put it in a store and read it like
 * any other key: `s.total = computed(() => s.a + s.b)`. Inside the object
 * passed to `store()`, use the argument: `computed(s => s.a + s.b)`.
 */
export function computed<T>(fn: (s: any) => T): T {
  if (typeof fn !== "function") fail("computed(fn): fn must be a function.");
  return new Computed(fn) as unknown as T;
}

/* ------------------------------------------------------------------ */
/* Store, batch, listeners, effects                                    */
/* ------------------------------------------------------------------ */

export function store<T extends object>(init: T): T {
  if (init === null || typeof init !== "object")
    fail(`store() needs an object, got ${init === null ? "null" : typeof init}. Wrap it: store({ value: ... }).`);
  if ((init as any)[RAW] !== undefined) fail("store() was given a store. Pass a plain object.");
  if (Array.isArray(init))
    fail("store() needs an object. Wrap the array: store({ items: [...] }).");
  const p = Object.getPrototypeOf(init);
  if (p !== Object.prototype && p !== null)
    fail(`store() needs a plain object, got ${init.constructor?.name}. Use store({ ... }).`);
  if (find(init)) fail("This object is already inside a store. Copy it first: store({ ...obj }).");
  return new Root(init, null).proxy;
}

function rootOf(s: any, who: string): Root {
  const n = s && typeof s === "object" && s[RAW] ? find(s[RAW]) : undefined;
  if (!n || n.root !== n)
    fail(`${who}: the first argument must be a store made by store().`);
  return n as Root;
}

/** The plain object behind a store or any object inside it. Do not write to it. */
export function raw<T>(x: T): T {
  const r = x !== null && typeof x === "object" ? (x as any)[RAW] : undefined;
  return r !== undefined ? r : x;
}

/** The node of an object in a store, or undefined. For undo, saving, sync. */
export function nodeFor(x: any): Node | undefined {
  return x !== null && typeof x === "object" ? find(raw(x)) : undefined;
}

/** After a deleted key is put back, move it to where it was among the keys. */
export function reorder(op: SetOp): void {
  const t = op.node.raw;
  const keys = Object.keys(t);
  const pos = op.pos ?? -1;
  if (pos < 0 || pos >= keys.length - 1) return;
  for (let i = pos; i < keys.length; i++) {
    const k = keys[i];
    if (k === op.key) continue;
    const v = t[k];
    delete t[k];
    t[k] = v;
  }
}

function unwrite(op: Op): void {
  const t = op.node.raw;
  if (op.key === undefined) {
    t.splice(op.at, op.ins.length, ...op.del);
    op.node.v = op.pv;
  } else {
    if (op.had) t[op.key] = op.before;
    else delete t[op.key];
    if (!op.has) reorder(op);
    op.node.untouch(op.key, op.pv, op.pc);
  }
}

/**
 * Run several writes as one. Listeners and effects hear about them once,
 * at the end. If `fn` throws, every write it made is taken back and
 * nobody is told.
 */
export function batch<R>(fn: () => R): R;
/** @deprecated 3.x form. The store argument is ignored. */
export function batch<R>(store: object, fn: () => R): R;
export function batch(a: any, b?: any): any {
  const fn = typeof a === "function" ? a : b;
  if (typeof fn !== "function") fail("batch(fn): fn must be a function.");
  return group(fn, true);
}

/** batch() without the async check, for event handlers. */
export function group<R>(fn: () => R, strict?: boolean): R {
  const mark = log.length;
  let ok = false;
  depth++;
  try {
    const r: any = fn();
    if (strict && r && typeof r.then === "function")
      fail("batch(fn): fn must not be async. Await first, then batch the writes.");
    ok = true;
    return r;
  } finally {
    if (!ok) {
      for (let i = log.length - 1; i >= mark; i--) unwrite(log[i]);
      if (log.length > mark) epoch++;
      log.length = mark;
    }
    if (--depth === 0) flush();
  }
}

/** Run writes tagged with where they came from ("undo", "sync", "load"). */
export function as<R>(tag: string, fn: () => R): R {
  const prev = origin;
  origin = tag;
  try {
    return batch(fn);
  } finally {
    origin = prev;
  }
}

function flush(): void {
  if (busy) {
    again = true;
    return;
  }
  if (log.length > 0 || effects.size > 0) drain();
  if (views.size > 0 && !queued) {
    queued = true;
    queueMicrotask(tick);
  }
}

function drain(): void {
  let err: unknown;
  let threw = false;
  let turns = 0;
  busy = true;
  try {
    do {
      again = false;
      if (++turns > 100)
        fail("A listener or effect() keeps writing what wakes it. It ran 100 times.");
      const ops = log;
      log = [];
      for (let i = 0; i < ops.length; ) {
        const root = ops[i].node.root;
        let j = i + 1;
        while (j < ops.length && ops[j].node.root === root) j++;
        const part = i === 0 && j === ops.length ? ops : ops.slice(i, j);
        for (const l of root.ls.slice())
          try {
            l(part);
          } catch (e) {
            if (!threw) (threw = true), (err = e);
          }
        i = j;
      }
      // Same shortcut as tick(): when every written cell has one known
      // reader, only those effects are looked at.
      const d = edirty;
      edirty = [];
      const work: any[] = [];
      let fast = d.length <= CAP;
      for (let i = 0; fast && i < d.length; i++) fast = collect(d[i], work, 0);
      for (const e of fast ? work : effects)
        if (e instanceof Effect && effects.has(e) && stale(e.s))
          try {
            e.go();
          } catch (x) {
            if (!threw) (threw = true), (err = x);
          }
    } while (again || log.length > 0);
  } finally {
    busy = false;
  }
  if (threw) throw err;
}

/**
 * Repaint. Versions are the truth, and checking every reader is always
 * right. But when each written cell has exactly one reader, that reader
 * is known, and only it needs a look: one row edit in a long list costs
 * the same as in a short one.
 */
function tick(): void {
  queued = false;
  const d = dirty;
  dirty = [];
  let fast = d.length <= CAP;
  const work: { wake(): void }[] = []; // may name a reader twice; waking twice is harmless
  for (let i = 0; fast && i < d.length; i++) fast = collect(d[i], work, 0);
  if (fast) for (const w of work) w.wake();
  else for (const v of views) v.refresh();
}

function collect(c: Cell, work: any[], n: number): boolean {
  const o = c.o;
  if (o === null || o.gone) return true;
  if (o === MANY || n > 50) return false;
  const t = o.own;
  if (t === null) return true;
  if (t instanceof Computed) return collect(t, work, n + 1);
  work.push(t);
  return true;
}

/** For the renderer: be refreshed in a microtask after any write. */
export function watch(v: { refresh(): void }): () => void {
  views.add(v);
  return () => views.delete(v);
}

/** Wait until components have repainted. */
export function settled(): Promise<void> {
  return new Promise((r) => queueMicrotask(() => queueMicrotask(r)));
}

/**
 * Hear every write to one store, as records, once per batch.
 * Listeners get the records, not snapshots; call json(store) for a copy.
 */
export function listen(s: object, fn: Listener): () => void {
  const r = rootOf(s, "listen(store, fn)");
  if (typeof fn !== "function") fail("listen(store, fn): fn must be a function.");
  r.ls.push(fn);
  return () => {
    const i = r.ls.indexOf(fn);
    if (i >= 0) r.ls.splice(i, 1);
  };
}

/** 3.x name. Calls `fn(store, ops)` after each write or batch. */
export function onUpdate<T extends object>(s: T, fn: (state: T, ops: Op[]) => void): () => void {
  if (typeof s === "function")
    fail("onUpdate(store, fn): the arguments are swapped.");
  return listen(s, (ops) => fn(s, ops));
}

class Effect {
  s = new Scope();
  fn: () => void;
  constructor(fn: () => void) {
    this.fn = fn;
    this.s.own = this;
  }
  wake(): void {} // effects run in the flush, before any repaint
  go(): void {
    run(this.s, this.fn);
  }
}

/** Run `fn` now, and again after any write to something it read. */
export function effect(fn: () => void): () => void {
  if (typeof fn !== "function") fail("effect(fn): fn must be a function.");
  const e = new Effect(fn);
  e.go();
  effects.add(e);
  return () => {
    e.s.gone = true;
    effects.delete(e);
  };
}

/** A plain deep copy, with computed values worked out. */
export function json<T>(x: T): T {
  return copy(raw(x), [], undefined);
}

function copy(v: any, path: any[], root: Root | undefined): any {
  if (v === null || typeof v !== "object") return v;
  if (v instanceof Computed) return copy(raw(v.read(root && root.proxy)), path, root);
  const arr = Array.isArray(v);
  if (!arr) {
    const p = Object.getPrototypeOf(v);
    if (p !== Object.prototype && p !== null) return v;
  }
  if (path.includes(v)) fail("json(): the data contains a cycle.");
  let n = find(v);
  if (n !== undefined) root = n.root;
  // Inside a computed, effect or render, a copy still counts as a read.
  if (ctx !== null && root !== undefined) {
    if (n === undefined) (wrap(v, root), (n = find(v)));
    dep(n!);
  }
  path.push(v);
  let out: any;
  if (arr) {
    out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = copy(v[i], path, root);
  } else {
    out = {};
    for (const k of Object.keys(v)) {
      if (ctx !== null && n === root) dep(root!.cell(k));
      out[k] = copy(v[k], path, root);
    }
  }
  path.pop();
  return out;
}
