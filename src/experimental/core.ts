/**
 * EXPERIMENT (v4 research, not exported from the package): a from-scratch core
 * for a proxy store with direct mutation.
 *
 *   const s = store({ count: 0, rows: [{ n: 0 }] });
 *   subscribe(() => console.log(s.rows[0].n));   // tracks exactly rows / 0 / n
 *   s.rows[0].n++;                               // runs that one subscriber
 *
 * Design in one paragraph
 * -----------------------
 * Reactivity is keyed by raw object identity: one raw object has one `Meta`,
 * and the Meta *is* its Proxy handler, so a trap never has to look its state
 * up. A property gets a graph `Node` only when something tracked reads it, and
 * the node goes away with its last subscriber. Dependencies are a push-pull
 * graph in the style of Alien Signals (dirty / pending flags pushed down,
 * values pulled on demand) over doubly-linked subscriber lists, so a
 * subscriber that re-runs with the same reads allocates nothing. A write
 * stores the value, sets one bit on the node and threads the node onto an
 * intrusive list; subscribers are found only when that list is drained (end of
 * the write, end of `batch`, or a microtask). Snapshots are copy-on-write
 * along the written path: each Meta carries an epoch stamp and, once an object
 * has been snapshotted or deeply subscribed, a link to its parents.
 *
 * Internal field names are one letter because every byte ships; each is
 * documented where it is declared.
 */

// ---------------------------------------------------------------------------
// Graph
// ---------------------------------------------------------------------------

/** Subscriber flags (computed / effect). */
const DIRTY = 1; // a direct dependency changed: must re-run
const PENDING = 2; // an upstream computed may have changed: check first
const RUNNING = 4; // its function is on the stack
const EFFECT = 8; // runs on its own (not pulled)
const COMPUTED = 16;
const STOPPED = 32;
const MANUAL = 64; // effect that only reports a change (see `watch`)
const FAILED = 256; // computed whose function threw: its value is the error
/** Source-node flag. Never overlaps DIRTY / PENDING, which `checkDirty` reads. */
const QUEUED = 128; // node is on the dirty list

/** Meta flags. */
const WATCHED = 1; // children carry parent links (it was snapshotted or deep-subscribed)
const HAS_DEEP = 2; // a DEEP node exists
const HAS_ITER = 4; // an ITER node exists
const BIG = 8; // nodes live in a Map instead of a linked list
const HAS_COMPUTED = 16; // a computed may sit at or below: its snapshot is re-checked
const SNAPPING = 32; // its snapshot is being built (cycle guard)

interface Link {
  d: Dep; // d: dependency
  s: Sub; // s: subscriber
  nd: Link | undefined; // nd: next dependency of the same subscriber
  ps: Link | undefined; // ps: previous subscriber of the same dependency
  ns: Link | undefined; // ns: next subscriber of the same dependency
  v: number; // v: run id that last used this link
}

/** One tracked property of one object (or its ITER / DEEP pseudo-key). */
class Node {
  f = 0; // f: flags
  s: Link | undefined = undefined; // s: first subscriber link
  e: Link | undefined = undefined; // e: last subscriber link
  x: Node | undefined = undefined; // x: next node of the same object
  q: Node | undefined = undefined; // q: next node on the dirty list
  o: Meta; // o: owning object
  k: PropertyKey; // k: property key
  constructor(o: Meta, k: PropertyKey) {
    this.o = o;
    this.k = k;
  }
}

class Computed {
  f = COMPUTED | DIRTY;
  s: Link | undefined = undefined;
  e: Link | undefined = undefined;
  d: Link | undefined = undefined; // d: first dependency link
  t: Link | undefined = undefined; // t: last dependency link used by the current run
  v: any = undefined; // v: cached value (or the error, when FAILED)
  c: any = undefined; // c: `this` for the function (the object it is read from)
  fn: (this: any) => any;
  constructor(fn: () => any) {
    this.fn = fn;
  }
}

class Effect {
  f = EFFECT;
  d: Link | undefined = undefined;
  t: Link | undefined = undefined;
  q: Effect | undefined = undefined; // q: next effect waiting to run
  fn: () => void;
  constructor(fn: () => void) {
    this.fn = fn;
  }
}

type Dep = Node | Computed;
type Sub = Computed | Effect;

let activeSub: Sub | undefined; // subscriber whose function is collecting reads
let batchDepth = 0;
let flushing = false;
let runId = 0; // id of the run that is collecting reads
let runIds = 0;
let epoch = 1; // snapshot epoch: moves only when someone observed versions
let dirtyHead: Node | undefined; // written nodes not yet pushed to subscribers
let dirtyTail: Node | undefined;
let queueHead: Effect | undefined; // effects waiting to run
let queueTail: Effect | undefined;
let auto = false; // true: drain in a microtask instead of at the end of the write
let planned = false;

/** Put a written node on the dirty list. No allocation, O(1), idempotent. */
function dirty(n: Node): void {
  if (!(n.f & QUEUED)) {
    n.f |= QUEUED;
    if (dirtyTail !== undefined) dirtyTail.q = n;
    else dirtyHead = n;
    dirtyTail = n;
  }
}

function enqueue(e: Effect): void {
  if (queueTail !== undefined) queueTail.q = e;
  else queueHead = e;
  queueTail = e;
}

/** Push every written node to its subscribers. Sets flags, runs nothing. */
function drain(): void {
  let n = dirtyHead;
  dirtyHead = dirtyTail = undefined;
  // Subscribers are about to learn about these versions; later writes need new ones.
  epoch++;
  while (n !== undefined) {
    const next = n.q;
    n.q = undefined;
    n.f &= ~QUEUED;
    for (let l = n.s; l !== undefined; l = l.ns) {
      const sub = l.s;
      const f = sub.f;
      if (f & DIRTY) continue;
      sub.f = f | DIRTY;
      if (f & EFFECT) {
        if (!(f & PENDING)) enqueue(sub as Effect);
      } else if (!(f & PENDING)) mark((sub as Computed).s);
    }
    n = next;
  }
}

/** Everything downstream of a computed that may change is PENDING. */
function mark(l: Link | undefined): void {
  for (; l !== undefined; l = l.ns) {
    const sub = l.s;
    const f = sub.f;
    if (f & (DIRTY | PENDING)) continue;
    sub.f = f | PENDING;
    if (f & EFFECT) enqueue(sub as Effect);
    else mark((sub as Computed).s);
  }
}

/** A computed's value changed: subscribers that were only PENDING are now DIRTY. */
function confirm(l: Link | undefined): void {
  for (; l !== undefined; l = l.ns) {
    const sub = l.s;
    if ((sub.f & (DIRTY | PENDING)) === PENDING) sub.f |= DIRTY;
  }
}

function link(dep: Dep, sub: Sub): void {
  const tail = sub.t;
  if (tail !== undefined && tail.d === dep) return;
  const next = tail !== undefined ? tail.nd : sub.d;
  if (next !== undefined && next.d === dep) {
    next.v = runId;
    sub.t = next;
    return;
  }
  append(dep, sub, tail, next);
}

function append(
  dep: Dep,
  sub: Sub,
  tail: Link | undefined,
  next: Link | undefined
): void {
  const last = dep.e;
  // Already linked earlier in this same run (a, b, a): keep one link.
  if (last !== undefined && last.v === runId && last.s === sub) return;
  const l: Link = { d: dep, s: sub, nd: next, ps: last, ns: undefined, v: runId };
  sub.t = l;
  if (tail !== undefined) tail.nd = l;
  else sub.d = l;
  dep.e = l;
  if (last !== undefined) last.ns = l;
  else dep.s = l;
}

/** Drop the dependencies the last run did not read again. */
function purge(sub: Sub): void {
  const tail = sub.t;
  let l = tail !== undefined ? tail.nd : sub.d;
  if (l === undefined) return;
  if (tail !== undefined) tail.nd = undefined;
  else sub.d = undefined;
  do {
    const dep = l.d;
    const p = l.ps;
    const n = l.ns;
    if (n !== undefined) n.ps = p;
    else dep.e = p;
    if (p !== undefined) p.ns = n;
    else if ((dep.s = n) === undefined) unwatched(dep);
    l = l.nd;
  } while (l !== undefined);
}

/** A dependency lost its last subscriber. */
function unwatched(dep: Dep): void {
  if (dep.f & COMPUTED) {
    // Let go of its own dependencies so an unused computed can be collected.
    const c = dep as Computed;
    if (c.d !== undefined && !(c.f & RUNNING)) {
      c.f |= DIRTY;
      c.t = undefined;
      purge(c);
    }
    return;
  }
  const n = dep as Node;
  const m = n.o;
  if (m.f & BIG) {
    const map = m.n as Map<PropertyKey, Node>;
    map.delete(n.k);
    if (!map.size) {
      m.n = undefined;
      m.f &= ~BIG;
    }
  } else {
    let x = m.n as Node | undefined;
    if (x === n) m.n = n.x;
    else {
      while (x !== undefined && x.x !== n) x = x.x;
      if (x !== undefined) x.x = n.x;
    }
  }
  if (n.k === DEEP) m.f &= ~HAS_DEEP;
  else if (n.k === ITER) m.f &= ~HAS_ITER;
}

/**
 * Run `sub.fn` collecting its reads. Afterwards the subscriber depends on
 * exactly what this run read (also when it threw: up to the throw).
 */
function collect(sub: Sub, self: any): any {
  const prevSub = activeSub;
  const prevRun = runId;
  activeSub = sub;
  runId = ++runIds;
  sub.t = undefined;
  try {
    return sub.fn.call(self);
  } finally {
    activeSub = prevSub;
    runId = prevRun;
    sub.f &= ~RUNNING;
    if (sub.f & STOPPED) sub.t = undefined;
    purge(sub);
  }
}

/** Bring a DIRTY or PENDING computed up to date. True if its value changed. */
function refresh(c: Computed): boolean {
  let f = c.f;
  if (f & RUNNING) return false; // dependency cycle: keep the last value
  if (!(f & DIRTY)) {
    c.f = f | RUNNING; // guards a cyclic check
    const changed = checkDirty(c);
    f = c.f &= ~RUNNING;
    if (!changed && !(f & DIRTY)) {
      c.f = f & ~PENDING;
      return false;
    }
  }
  const old = c.v;
  c.f = (f & ~(DIRTY | PENDING | FAILED)) | RUNNING;
  try {
    c.v = collect(c, c.c);
    if (!(f & FAILED) && is(old, c.v)) return false;
  } catch (err) {
    // Cache the error like a value: readers rethrow it until a dependency changes.
    c.v = err;
    c.f |= FAILED;
  }
  confirm(c.s);
  return true;
}

/** Did any dependency of a PENDING subscriber really change? */
function checkDirty(sub: Sub): boolean {
  for (let l = sub.d; l !== undefined; l = l.nd) {
    const dep = l.d;
    if (dep.f & (DIRTY | PENDING) && refresh(dep as Computed)) return true;
    if (sub.f & DIRTY) return true;
  }
  return false;
}

function readComputed(c: Computed, self: any): any {
  if (dirtyHead !== undefined) drain();
  if (self !== undefined && c.c !== self) {
    c.c = self;
    c.f |= DIRTY;
  }
  // Link first, so a reader that catches the error still depends on it.
  if (activeSub !== undefined) link(c, activeSub);
  if (c.f & (DIRTY | PENDING)) refresh(c);
  if (c.f & FAILED) throw c.v;
  return c.v;
}

function runEffect(e: Effect): void {
  const f = e.f;
  if (f & STOPPED) return;
  if (f & DIRTY || (f & PENDING && checkDirty(e))) {
    if (f & MANUAL) {
      e.f = f & ~(DIRTY | PENDING);
      const prev = activeSub;
      activeSub = undefined;
      try {
        e.fn();
      } finally {
        activeSub = prev;
      }
    } else {
      e.f = (f & ~(DIRTY | PENDING)) | RUNNING;
      collect(e, undefined);
    }
  } else e.f = f & ~PENDING;
}

/** More re-entrant rounds than this in one flush is treated as a cycle. */
const MAX_ROUNDS = 100;

/**
 * Run the waiting subscribers. One that throws does not stop the others; the
 * first error is rethrown to the code that caused the flush.
 */
function flush(): void {
  if (flushing) return;
  flushing = true;
  let failed = false;
  let error: unknown;
  let rounds = 0;
  let last: Effect | undefined;
  try {
    for (;;) {
      if (dirtyHead !== undefined) drain();
      const e = queueHead;
      if (e === undefined) break;
      if (last === undefined) last = queueTail;
      if ((queueHead = e.q) === undefined) queueTail = undefined;
      e.q = undefined;
      try {
        runEffect(e);
      } catch (err) {
        if (!failed) {
          failed = true;
          error = err;
        }
      }
      if (e === last) {
        last = undefined;
        if (++rounds > MAX_ROUNDS) {
          // Forget what is still waiting so stores stay usable, then report.
          for (let x = queueHead; x !== undefined; ) {
            const nx: Effect | undefined = x.q;
            x.q = undefined;
            x.f &= ~(DIRTY | PENDING);
            x = nx;
          }
          for (let n = dirtyHead; n !== undefined; ) {
            const nn: Node | undefined = n.q;
            n.q = undefined;
            n.f &= ~QUEUED;
            n = nn;
          }
          queueHead = queueTail = dirtyHead = dirtyTail = undefined;
          throw new Error("jods: subscribers keep re-triggering each other");
        }
      }
    }
  } finally {
    flushing = false;
  }
  if (failed) throw error;
}

/** After a write: deliver now, or later if a batch or a microtask owns delivery. */
function settle(): void {
  if (batchDepth === 0 && (dirtyHead !== undefined || queueHead !== undefined)) {
    if (!auto) flush();
    else if (!planned) {
      planned = true;
      queueMicrotask(() => {
        planned = false;
        flush();
      });
    }
  }
}

/**
 * Deliver pending notifications now (useful with `setAutoBatch(true)`).
 * Inside `batch` or a subscriber's first run it waits for that to end.
 */
export function flushSync(): void {
  if (batchDepth === 0) flush();
}

// ---------------------------------------------------------------------------
// Reactive objects
// ---------------------------------------------------------------------------

/** Key that returns an object's Meta through its proxy. */
const META: unique symbol = Symbol() as any;
/** Brand that holds the Computed behind a `computed()` function. */
const BRAND: unique symbol = Symbol() as any;
/** Pseudo-keys. ITER: the key set / array contents. DEEP: anything below. */
const ITER: unique symbol = Symbol() as any;
const DEEP: unique symbol = Symbol() as any;

const metas = new WeakMap<object, Meta>();
const objectProto = Object.prototype;
const arrayProto = Array.prototype as any;
const getProto = Object.getPrototypeOf;
const isArray = Array.isArray;
const is = Object.is;

/** Array-method receiver cached by the `get` trap that handed the method out. */
let lastArray: Meta | undefined;

/** Per-object state. It is also the object's ProxyHandler. */
class Meta {
  f = 0; // f: flags
  v = 0; // v: epoch of the last write in this subtree
  p: any = undefined; // p: the proxy (made on first use)
  n: Node | Map<PropertyKey, Node> | undefined = undefined; // n: nodes
  u: Meta | Meta[] | undefined = undefined; // u: parents, once WATCHED
  s: any = undefined; // s: cached snapshot, cleared by a write below
  t: any; // t: the raw object
  constructor(t: object) {
    this.t = t;
  }

  get(t: any, k: PropertyKey, r: any): any {
    if (k === META) return this;
    const v = t[k];
    if (activeSub !== undefined) track(this, k);
    const ty = typeof v;
    if (ty === "object") return v === null ? v : wrap(v);
    if (ty === "function") {
      const c = v[BRAND];
      return c !== undefined ? readComputed(c, r) : v;
    }
    if (v === undefined && k === "toJSON") return toJSON;
    return v;
  }

  set(t: any, k: PropertyKey, v: any): boolean {
    if (typeof v === "object" && v !== null) {
      const vm = v[META];
      if (vm !== undefined) v = vm.t; // store raw values only
    }
    const old = t[k];
    const had = old !== undefined || k in t;
    if (had && is(old, v)) return true;
    t[k] = v;
    if (this.n !== undefined) {
      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (!had && this.f & HAS_ITER) dirty(peek(this, ITER)!);
    }
    wrote(this, old, v);
    return true;
  }

  has(t: any, k: PropertyKey): boolean {
    if (activeSub !== undefined) track(this, k);
    return k in t;
  }

  deleteProperty(t: any, k: PropertyKey): boolean {
    if (!(k in t)) return true;
    const old = t[k];
    if (!delete t[k]) return false;
    if (this.n !== undefined) {
      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (this.f & HAS_ITER) dirty(peek(this, ITER)!);
    }
    wrote(this, old, undefined);
    return true;
  }

  ownKeys(t: any): (string | symbol)[] {
    if (activeSub !== undefined) track(this, ITER);
    return Reflect.ownKeys(t);
  }
}

class ArrayMeta extends Meta {
  get(t: any, k: PropertyKey): any {
    if (k === META) return this;
    const v = t[k];
    const ty = typeof v;
    if (ty === "function") {
      const fn = arrayFns[k as any];
      if (fn !== undefined) {
        lastArray = this;
        return fn;
      }
      if (v === arrayProto[k]) return v; // other built-ins work through the traps
    }
    if (activeSub !== undefined) track(this, k);
    if (ty === "object") return v === null ? v : wrap(v);
    if (ty === "function") {
      const c = v[BRAND];
      return c !== undefined ? readComputed(c, undefined) : v;
    }
    return v;
  }

  set(t: any, k: PropertyKey, v: any): boolean {
    if (typeof v === "object" && v !== null) {
      const vm = v[META];
      if (vm !== undefined) v = vm.t;
    }
    const old = t[k];
    const had = old !== undefined || k in t;
    if (had && is(old, v)) return true;
    const len = t.length;
    const shrink = k === "length" && v < len;
    // Elements a shorter length drops: their parent links must go too.
    const gone = shrink && this.f & WATCHED ? t.slice(v) : undefined;
    if (shrink && this.n !== undefined)
      each(this, (n) => {
        const i = n.k;
        // A tracked slot that exists now and is about to be cut off.
        if (typeof i === "string" && +i >= v && +i < len && i in t) dirty(n);
      });
    t[k] = v;
    if (this.n !== undefined) {
      const x = peek(this, k);
      if (x !== undefined) dirty(x);
      if (!shrink && t.length !== len) {
        const ln = peek(this, "length");
        if (ln !== undefined) dirty(ln);
      }
      if (this.f & HAS_ITER) dirty(peek(this, ITER)!);
    }
    if (gone !== undefined) {
      for (let i = 0; i < gone.length; i++) orphan(gone[i], this);
      wrote(this, undefined, undefined);
    } else wrote(this, old, v);
    return true;
  }
}

/** Find a node. */
function peek(m: Meta, k: PropertyKey): Node | undefined {
  const n = m.n;
  if (m.f & BIG) return (n as Map<PropertyKey, Node>).get(k);
  for (let x = n as Node | undefined; x !== undefined; x = x.x)
    if (x.k === k) return x;
}

function each(m: Meta, fn: (n: Node) => void): void {
  const n = m.n;
  if (m.f & BIG) (n as Map<PropertyKey, Node>).forEach(fn);
  else for (let x = n as Node | undefined; x !== undefined; x = x.x) fn(x);
}

/** Find or create a node. A short list first, a Map once an object has many. */
function node(m: Meta, k: PropertyKey): Node {
  const n = m.n;
  let x: Node | undefined;
  if (m.f & BIG) {
    const map = n as Map<PropertyKey, Node>;
    if ((x = map.get(k)) === undefined) map.set(k, (x = new Node(m, k)));
  } else {
    let count = 0;
    for (x = n as Node | undefined; x !== undefined; x = x.x) {
      if (x.k === k) return x;
      count++;
    }
    x = new Node(m, k);
    if (count > 7) {
      const map = new Map<PropertyKey, Node>();
      for (let y = n as Node | undefined; y !== undefined; y = y.x) map.set(y.k, y);
      map.set(k, x);
      m.n = map;
      m.f |= BIG;
    } else {
      x.x = n as Node | undefined;
      m.n = x;
    }
  }
  if (k === ITER) m.f |= HAS_ITER;
  else if (k === DEEP) m.f |= HAS_DEEP;
  return x;
}

/**
 * Record that the running subscriber read `m[k]`.
 * A subscriber usually repeats its last run, so the link it used at this
 * position last time already names the node: no lookup, no allocation.
 */
function track(m: Meta, k: PropertyKey): void {
  const sub = activeSub!;
  const tail = sub.t;
  const next = tail !== undefined ? tail.nd : sub.d;
  if (next !== undefined) {
    const d = next.d as Node;
    if (d.o === m && d.k === k) {
      next.v = runId;
      sub.t = next;
      return;
    }
  }
  if (tail !== undefined) {
    const d = tail.d as Node;
    if (d.o === m && d.k === k) return;
  }
  append(node(m, k), sub, tail, next);
}

/** Meta for a value found inside raw data; made on demand for plain objects and arrays. */
function metaOf(o: any): Meta | undefined {
  let m = metas.get(o);
  if (m === undefined) {
    const pm = o[META];
    if (pm !== undefined) return pm; // a reactive proxy sitting inside raw data
    // A frozen target must return its own values from `get`; leave it plain.
    if (!Object.isExtensible(o)) return;
    if (isArray(o)) m = new ArrayMeta(o);
    else {
      const proto = getProto(o);
      if (proto !== objectProto && proto !== null) return;
      m = new Meta(o);
    }
    metas.set(o, m);
  }
  return m;
}

function wrap(o: any): any {
  const m = metaOf(o);
  if (m === undefined) return o;
  const p = m.p;
  return p !== undefined ? p : (m.p = new Proxy(m.t, m));
}

const wrapValue = (v: any): any =>
  typeof v === "object" && v !== null ? wrap(v) : v;

const unwrap = (v: any): any => {
  if (typeof v === "object" && v !== null) {
    const m = v[META];
    if (m !== undefined) return m.t;
  }
  return v;
};

/** After any change to `m`: version stamps, parent links, then delivery. */
function wrote(m: Meta, old: any, v: any): void {
  stamp(m);
  if (m.f & WATCHED) {
    if (typeof old === "object" && old !== null) orphan(old, m);
    adoptValue(v, m);
  }
  settle();
}

/**
 * Mark `m` and everything that contains it as changed in this epoch.
 * The epoch moves only when a snapshot or a notification consumed it, so
 * repeated writes between two observations stop at the first check.
 */
function stamp(m: Meta): void {
  if (m.v !== epoch) {
    m.v = epoch;
    m.s = undefined;
    if (m.f & HAS_DEEP) dirty(peek(m, DEEP)!);
    const u = m.u;
    if (u !== undefined) {
      if (isArray(u)) for (let i = 0; i < u.length; i++) stamp(u[i]);
      else stamp(u);
    }
  }
}

/** A computed may now sit at or below `m`: its snapshots need re-checking. */
function flagUp(m: Meta): void {
  if (!(m.f & HAS_COMPUTED)) {
    m.f |= HAS_COMPUTED;
    const u = m.u;
    if (u !== undefined) {
      if (isArray(u)) u.forEach(flagUp);
      else flagUp(u);
    }
  }
}

/** `v` now sits inside WATCHED `parent`. */
function adoptValue(v: any, parent: Meta): void {
  if (typeof v === "object") {
    const c = v !== null ? metaOf(v) : undefined;
    if (c !== undefined) {
      const u = c.u;
      if (u === undefined) c.u = parent;
      else if (isArray(u)) u.push(parent);
      else c.u = [u, parent];
      if (!(c.f & WATCHED)) watchTree(c);
      if (c.f & HAS_COMPUTED) flagUp(parent);
    }
  } else if (typeof v === "function" && v[BRAND] !== undefined) flagUp(parent);
}

/** One occurrence of `child` left `parent`. */
function orphan(child: any, parent: Meta): void {
  if (typeof child !== "object" || child === null) return;
  const c = metas.get(child) || (child[META] as Meta | undefined);
  if (c === undefined) return;
  const u = c.u;
  if (u === parent) c.u = undefined;
  else if (isArray(u)) {
    const i = u.indexOf(parent);
    if (i >= 0) u.splice(i, 1);
  }
}

/** Give every object below `m` a link to its parents. Safe on cycles. */
function watchTree(m: Meta): void {
  m.f |= WATCHED;
  const t = m.t;
  if (isArray(t)) for (let i = 0; i < t.length; i++) adoptValue(t[i], m);
  else for (const k in t) adoptValue(t[k], m);
}

/** The node that hears about every change at or below `m`. */
function deep(m: Meta): Node {
  if (!(m.f & HAS_DEEP)) {
    if (!(m.f & WATCHED)) watchTree(m);
    // Stamps written before this node existed must not hide later writes.
    epoch++;
  }
  return node(m, DEEP);
}

// ---------------------------------------------------------------------------
// Arrays: run the native method on the raw array, then report what changed
// ---------------------------------------------------------------------------

const arrayFns: Record<PropertyKey, (...a: any[]) => any> = Object.create(null);

type Native = (...a: any[]) => any;

function methods(
  names: string,
  impl: (m: Meta, a: any[], native: Native, name: string) => any
): void {
  for (const name of names.split(" ")) {
    const native: Native = arrayProto[name];
    if (native)
      arrayFns[name] = function (this: any, ...a: any[]) {
        const l = lastArray;
        const m: Meta | undefined =
          l !== undefined && l.p === this ? l : this != null ? this[META] : undefined;
        // Borrowed for something that is not a store array: plain behaviour.
        return m !== undefined ? impl(m, a, native, name) : native.apply(this, a);
      };
  }
}

const wrapCompare = (a: any[]): void => {
  const cmp = a[0];
  if (cmp) a[0] = (x: any, y: any) => cmp(wrapValue(x), wrapValue(y));
};

methods("push pop shift unshift splice sort reverse fill copyWithin", (m, a, native, name) => {
  const t = m.t;
  const len = t.length;
  const spliced = name === "splice";
  const reorder = name === "sort" || name === "reverse";
  const rewrite = name === "fill" || name === "copyWithin";
  for (let i = 0; i < a.length; i++) a[i] = unwrap(a[i]);
  if (name === "sort") wrapCompare(a);
  // What each tracked slot held, so only real changes notify.
  let seen: any[] | undefined;
  if (m.n !== undefined) {
    seen = [];
    each(m, (n) => {
      if (typeof n.k === "string") seen!.push(n, t[n.k], n.k in t);
    });
  }
  const before: any[] | undefined = reorder || rewrite ? t.slice() : undefined;
  const res = native.apply(t, a);
  let changed = t.length !== len;
  if (!changed) {
    if (before !== undefined) {
      // A hole and `undefined` read the same but iterate differently.
      for (let i = 0; i < len && !changed; i++)
        changed = !is(before[i], t[i]) || i in before !== i in t;
    } else if (spliced) {
      // Same length: only the removed slots were rewritten (a removed hole is now filled).
      for (let i = 0; i < res.length && !changed; i++)
        changed = !is(res[i], a[i + 2]) || !(i in res);
    }
  }
  if (changed) {
    if (seen !== undefined)
      for (let i = 0; i < seen.length; i += 3) {
        const k = seen[i].k;
        if (!is(seen[i + 1], t[k]) || seen[i + 2] !== k in t) dirty(seen[i]);
      }
    if (m.f & HAS_ITER) dirty(peek(m, ITER)!);
    stamp(m);
    if (m.f & WATCHED) {
      if (rewrite) {
        for (let i = 0; i < len; i++) orphan(before![i], m);
        for (let i = 0; i < len; i++) adoptValue(t[i], m);
      } else if (spliced) {
        for (let i = 0; i < res.length; i++) orphan(res[i], m);
        for (let i = 2; i < a.length; i++) adoptValue(a[i], m);
      } else if (name === "pop" || name === "shift") orphan(res, m);
      else if (!reorder) for (let i = 0; i < a.length; i++) adoptValue(a[i], m);
    }
    settle();
  }
  return res === t ? m.p : spliced ? res.map(wrapValue) : wrapValue(res);
});

// Readers that walk the array: one ITER dependency instead of one per index,
// and no trap per element (an index read through a Proxy is the slowest trap).
methods(
  "forEach map filter find findIndex findLast findLastIndex some every flatMap",
  (m, a, native, name) => {
    if (activeSub !== undefined) track(m, ITER);
    const fn = a[0];
    const self = a[1];
    const p = m.p;
    const res = native.call(m.t, (v: any, i: number) => fn.call(self, wrapValue(v), i, p));
    return name === "filter"
      ? res.map(wrapValue)
      : name === "find" || name === "findLast"
        ? wrapValue(res)
        : res;
  }
);

methods("reduce reduceRight", (m, a, native) => {
  if (activeSub !== undefined) track(m, ITER);
  const fn = a[0];
  const p = m.p;
  // Without an initial value the first accumulator is a raw element.
  let first = a.length < 2;
  a[0] = (acc: any, v: any, i: number) => {
    if (first) {
      first = false;
      acc = wrapValue(acc);
    }
    return fn(acc, wrapValue(v), i, p);
  };
  const res = native.apply(m.t, a);
  return first ? wrapValue(res) : res;
});

methods("includes indexOf lastIndexOf", (m, a, native) => {
  if (activeSub !== undefined) track(m, ITER);
  a[0] = unwrap(a[0]);
  return native.apply(m.t, a);
});

methods("slice concat toReversed toSorted toSpliced with", (m, a, native, name) => {
  if (activeSub !== undefined) track(m, ITER);
  for (let i = 0; i < a.length; i++) {
    const v = a[i];
    const am: Meta | undefined = typeof v === "object" && v !== null ? v[META] : undefined;
    if (am !== undefined) {
      // concat reads the other array too.
      if (activeSub !== undefined && name === "concat") track(am, ITER);
      a[i] = am.t;
    }
  }
  if (name === "toSorted") wrapCompare(a);
  return native.apply(m.t, a).map(wrapValue);
});

methods("at", (m, a) => {
  const t = m.t;
  let i = Math.trunc(a[0]) || 0;
  if (i < 0) {
    if (activeSub !== undefined) track(m, "length");
    i += t.length;
  }
  if (activeSub !== undefined) track(m, "" + i);
  return wrapValue(t[i]);
});

methods("values", (m) => {
  const t = m.t;
  if (activeSub !== undefined) track(m, ITER);
  let i = 0;
  return {
    next() {
      return i < t.length
        ? { value: wrapValue(t[i++]), done: false }
        : { value: undefined, done: true };
    },
    [Symbol.iterator]() {
      return this;
    },
  };
});
arrayFns[Symbol.iterator] = arrayFns.values;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Make a reactive store. The root is copied one level deep (as in 3.x);
 * nested objects and arrays are used in place and wrapped on first access.
 */
export function store<T extends object>(initial: T): T {
  return wrap(isArray(initial) ? initial.slice() : { ...initial });
}

export interface ComputedFn<T> {
  (): T;
}

/** A cached derived value. Call it, or assign it to a store key and read the key. */
export function computed<T>(fn: (this: any) => T): ComputedFn<T> & T {
  const c = new Computed(fn);
  const read = (() => readComputed(c, undefined)) as any;
  read[BRAND] = c;
  return read;
}

export function isComputed(v: unknown): boolean {
  return typeof v === "function" && (v as any)[BRAND] !== undefined;
}

export type Unsubscribe = () => void;

function stop(e: Effect): void {
  const running = e.f & RUNNING;
  e.f = running | EFFECT | STOPPED;
  if (!running) {
    e.t = undefined;
    purge(e);
  }
}

function start(e: Effect): Unsubscribe {
  // Writes it is about to read are not news to it: push them out first.
  if (dirtyHead !== undefined) drain();
  e.f |= RUNNING;
  // Writes made by the first run are delivered once it has finished.
  batchDepth++;
  try {
    collect(e, undefined);
  } catch (err) {
    stop(e);
    throw err;
  } finally {
    if (!--batchDepth) settle();
  }
  return () => stop(e);
}

export interface SubscribeOptions {
  /** Do not call the callback until the first change. */
  skipInitialCall?: boolean;
  /** Pass `(next, prev)` snapshots. Default: only if the callback declares a parameter. */
  snapshot?: boolean;
}

/**
 * `subscribe(fn)`: run `fn` now and again whenever something it read changes.
 *
 * `subscribe(target, fn, options?)`: the same, and if `fn` reads nothing
 * reactive it is called for any change at or below `target`. When `fn`
 * declares parameters it receives `(next, prev)` snapshots: plain data,
 * unchanged parts shared between the two, never mutated afterwards.
 */
export function subscribe(fn: () => void): Unsubscribe;
export function subscribe<T extends object>(
  target: T,
  fn: (next: T, prev: T) => void,
  options?: SubscribeOptions
): Unsubscribe;
export function subscribe(a: any, b?: any, options?: SubscribeOptions): Unsubscribe {
  if (b === undefined) return start(new Effect(a));
  const m = reactiveMeta(a);
  const snap = options?.snapshot ?? b.length > 0;
  let prev: any = snap ? snapshotOf(m) : undefined;
  const e = new Effect(() => {
    // Computed values inside the snapshot become dependencies here.
    const next = snap ? snapshotOf(m) : undefined;
    const mark = e.t;
    const before = prev;
    prev = next;
    try {
      b(next, before);
    } finally {
      // It read nothing reactive itself: it wants every change below `target`.
      if (e.t === mark) link(deep(m), e);
    }
  });
  if (options?.skipInitialCall) {
    if (dirtyHead !== undefined) drain();
    const prevSub = activeSub;
    activeSub = e;
    link(deep(m), e);
    activeSub = prevSub;
    return () => stop(e);
  }
  return start(e);
}

/**
 * Lower-level than `subscribe`: `notify` is called when something read inside
 * `track(fn)` changes, and nothing is re-read until `track` is called again.
 * This is the shape a renderer needs (report now, paint later).
 */
export function watch(notify: () => void): {
  track<R>(fn: () => R): R;
  stop(): void;
} {
  const e = new Effect(notify);
  e.f |= MANUAL;
  return {
    track(fn) {
      if (e.f & STOPPED) return fn();
      if (dirtyHead !== undefined) drain();
      const prevSub = activeSub;
      const prevRun = runId;
      activeSub = e;
      runId = ++runIds;
      e.t = undefined;
      try {
        return fn();
      } finally {
        activeSub = prevSub;
        runId = prevRun;
        purge(e);
      }
    },
    stop() {
      stop(e);
    },
  };
}

/** Group writes: subscribers run once, when the outermost batch ends. */
export function batch<R>(fn: () => R): R;
export function batch<R>(store: object, fn: () => R): R;
export function batch(a: any, b?: any): any {
  batchDepth++;
  try {
    return (b || a)();
  } finally {
    if (!--batchDepth) settle();
  }
}

/** Read without subscribing. */
export function untracked<R>(fn: () => R): R {
  const prev = activeSub;
  activeSub = undefined;
  try {
    return fn();
  } finally {
    activeSub = prev;
  }
}

/**
 * `true`: deliver notifications in a microtask (writes in one turn coalesce;
 * `flushSync()` delivers at once). `false` (default): deliver at the end of
 * each write, as jods 3.x does.
 */
export function setAutoBatch(on: boolean): void {
  auto = on;
}

function reactiveMeta(x: any): Meta {
  const m = x !== null && typeof x === "object" ? (x[META] as Meta) : undefined;
  if (m === undefined) throw new TypeError("expected a jods store or part of one");
  return m;
}

/** Test hook: how many graph nodes an object currently carries. */
export function _nodes(x: any): number {
  let c = 0;
  each(reactiveMeta(x), () => c++);
  return c;
}

/** The raw object behind a store proxy (or the value itself). */
export function raw<T>(x: T): T {
  return unwrap(x);
}

// ---------------------------------------------------------------------------
// Snapshots
// ---------------------------------------------------------------------------

/**
 * Plain-data snapshot of a store or of any object inside one, with computed
 * values resolved. Unchanged objects keep their identity from one snapshot to
 * the next; a snapshot is never touched by later writes. Do not mutate it.
 * Inside a subscriber or computed, it subscribes to everything below.
 */
export function json<T>(x: T): T {
  const m = x !== null && typeof x === "object" ? ((x as any)[META] as Meta) : undefined;
  if (m === undefined) return clone(x, new Map());
  if (activeSub !== undefined) link(deep(m), activeSub);
  return snapshotOf(m);
}

function toJSON(this: any): any {
  return json(this);
}

function snapshotOf(m: Meta): any {
  if (!(m.f & WATCHED)) watchTree(m);
  try {
    return snapshot(m);
  } finally {
    // These versions are now held by a caller: the next write needs a new epoch.
    epoch++;
  }
}

function snapshot(m: Meta): any {
  const old = m.s;
  const f = m.f;
  // Valid cache, or a cycle back to an object whose snapshot is being built.
  if (old !== undefined && (!(f & HAS_COMPUTED) || f & SNAPPING)) return old;
  const t = m.t;
  const arr = isArray(t);
  const out: any = arr ? new Array(t.length) : {};
  const keys = arr ? undefined : Object.keys(t);
  const n = arr ? t.length : keys!.length;
  // Publish before descending so a cycle resolves to this same object.
  m.s = out;
  m.f = f | SNAPPING;
  let same = old !== undefined;
  try {
    for (let i = 0; i < n; i++) {
      const k = arr ? i : keys![i];
      let v = t[k];
      if (typeof v === "object") {
        const c = v !== null ? metaOf(v) : undefined;
        if (c !== undefined) v = snapshot(c);
      } else if (typeof v === "function" && v[BRAND] !== undefined)
        v = readComputed(v[BRAND], arr ? undefined : wrap(t));
      out[k] = v;
      if (same && !is(old[k], v)) same = false;
    }
  } catch (err) {
    m.s = undefined;
    throw err;
  } finally {
    m.f &= ~SNAPPING;
  }
  // Only computed values were re-checked and none moved: keep the old identity.
  if (same && (arr ? old.length : Object.keys(old).length) === n) return (m.s = old);
  return out;
}

/** Deep copy of data that is not part of a store (cycles and shared parts kept). */
function clone(x: any, seen: Map<any, any>): any {
  if (x === null || typeof x !== "object") return x;
  const m = (x as any)[META] as Meta | undefined;
  if (m !== undefined) return snapshotOf(m);
  if (seen.has(x)) return seen.get(x);
  const arr = isArray(x);
  if (!arr) {
    const proto = getProto(x);
    if (proto !== objectProto && proto !== null) return x;
  }
  const out: any = arr ? new Array(x.length) : {};
  seen.set(x, out);
  if (arr) for (let i = 0; i < x.length; i++) out[i] = clone(x[i], seen);
  else
    for (const k of Object.keys(x)) {
      const v = x[k];
      out[k] = typeof v === "function" && v[BRAND] !== undefined ? v() : clone(v, seen);
    }
  return out;
}
