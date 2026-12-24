import { isComputed } from "../core/computed-value";
import { Store, StoreState } from "../core/store";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../core/store/signal";
import { STORE_CTX, STORE_GEN, STORE_NESTED, STORE_QUIET } from "../core/store/store-meta";
import { isPlainObject } from "../core/store/traps/helpers";

type Ctx = { // Ctx: store subscription context
  [STORE_GEN]?: number;
  [STORE_NESTED]?: string | true;
  [STORE_QUIET]?: boolean;
  signals: Map<string, { 0: () => any }>;
  ck: Set<string>; // ck: definedComputedKeys
  proxy: any;
};

type Path = (string | number)[]; // Path: computed slot path
type Paths = Path[] & { // Paths: computedPaths
  held?: boolean; // held: found another store inside
  all?: boolean; // all: copy everything, reuse nothing
};
type Snap = { // Snap: cached json() snapshot
  gen?: number;
  snap: any;
  raws: Map<string, any>; // raws: raw top-level values it was made from
  cp: Paths;
};

const storeSnapshots = new WeakMap<object, Snap>();

function readComputed(read: () => any): any {
  const prev = getCurrentSubscriber();
  if (prev) setCurrentSubscriber(null);
  try {
    return read();
  } finally {
    if (prev) setCurrentSubscriber(prev);
  }
}

let own: any; // own: context of the store that json() reads now

/** Not a Date, Map, class instance or element. */
const isData = (value: any): boolean => Array.isArray(value) || isPlainObject(value);

// Values same() may still compare for this root key. Cyclic or heavily shared
// data would otherwise be walked again on every path that leads to it.
let left = 0;

/**
 * True when `prev` is still an exact snapshot of `obj`. Without `pairs`, nothing
 * is allocated, and computed values, wrappers, dates, very deep (maybe cyclic)
 * data and an empty budget answer false: the caller then clones. With `pairs`,
 * `obj` is a snapshot too, and may hold itself.
 */
function same(obj: any, prev: any, depth: number, pairs?: Map<any, Set<any>>): boolean {
  if (!isData(obj) || (pairs && obj === prev)) return Object.is(obj, prev) && !isComputed(obj);
  if (!isData(prev) || obj[STORE_CTX] || obj.__isProxy || --left < 0) return false; // __isProxy: nested proxy marker
  if (pairs) {
    const met = pairs.get(obj) || new Set();
    if (met.has(prev)) return true;
    pairs.set(obj, met.add(prev));
  } else if (depth > 199) return !!(left = 0);
  if (Array.isArray(obj)) {
    let i = obj.length;
    if (!Array.isArray(prev) || prev.length !== i) return false;
    while (i--) if (!same(obj[i], prev[i], depth + 1, pairs)) return false;
    return true;
  }
  if (Array.isArray(prev)) return false;
  const keys = Object.keys(prev);
  let n = 0; // n: keys matched so far; order counts, JSON text shows it
  for (const key in obj)
    if (keys[n++] !== key || !same(obj[key], prev[key], depth + 1, pairs)) return false;
  return n === keys.length;
}

/**
 * Clone `obj`, reusing the parts of `prev` (its last snapshot) that still hold
 * the same values. They are compared, not tracked, so a reused part is not stale.
 */
function deepClone(
  obj: any,
  cp: Paths,
  slot?: string | number,
  prev?: any, // prev: last snapshot of the same slot
  live?: boolean, // live: from a computed value, so a Date or an element stays as it is
  up: Path = [], // up: path of the object that holds this one
  vis = new Map<object, any>() // vis: visited clone map
): any {
  if (obj === null || typeof obj !== "object" || (live && !isData(obj))) return obj;
  // As in JSON.stringify(). A date has no keys, so a copy would be `{}`.
  if (obj instanceof Date) return obj.toJSON();
  if (same(obj, prev, 0)) return prev;
  const inner = obj[STORE_CTX]; // inner: context of a store inside
  if (inner) obj = inner.proxy; // a store read through two others is two proxies
  // A list that went through filter() or a spread holds wrappers of this store itself.
  else if (own && obj.__own === own) obj = obj.__raw; // __raw: raw nested value
  // Another store, or a part of one, can change without telling this one.
  if (!live && (inner || obj.__isProxy)) cp.held = true; // __isProxy: nested proxy marker
  if (vis.has(obj)) return vis.get(obj);
  const path = up.concat(slot!);
  const arr = Array.isArray(obj);
  let out: any = arr ? [] : {}; // out: cloned object
  vis.set(obj, out);
  const put = (key: any, value: any): void => {
    const computed = !arr && isComputed(value);
    if (computed) {
      value = readComputed(value);
      if (!live) cp.push(path.concat(key));
    }
    out[key] =
      computed && !cp.all ? value : deepClone(value, cp, key, prev?.[key], live || computed, path, vis);
  };
  if (arr) for (let i = 0; i < obj.length; i++) put(i, obj[i]);
  else for (const key in obj) put(key, obj[key]);
  if (same(out, prev, 0, new Map())) vis.set(obj, (out = prev));
  return out;
}

/** True when no computed value under these paths changed since `snap`. */
const unchanged = (proxy: any, snap: any, paths: Path[]): boolean =>
  paths.every((path) => {
    const at = (root: any) => path.reduce((value, key) => value[key], root);
    return Object.is(at(snap), readComputed(() => at(proxy)));
  });

/** With `all`, for a store with another inside: every object in `snap` is new. */
function build(ctx: Ctx, last?: Snap, all?: boolean): Snap {
  const { proxy, signals, ck } = ctx;
  const nested = ctx[STORE_NESTED];
  ctx[STORE_NESTED] = undefined;
  const cp: Paths = [];
  cp.all = all;
  const outer = own; // A computed value may call json() itself
  own = ctx;
  const snap: any = {};
  const raws = new Map<string, any>();
  const inner = last?.cp.filter((path) => path.length > 1); // inner: computed values below the root
  for (const [key, signal] of signals) {
    if ((signal[0] as any).__del) continue; // __del: deleted tombstone
    const raw = signal[0](); // also of a computed: a reader must hear about a new one
    if (ck.has(key)) continue;
    raws.set(key, raw);
    const paths = inner?.filter((path) => path[0] === key);
    if (
      last &&
      nested !== true &&
      nested !== key &&
      last.raws.get(key) === raw &&
      unchanged(proxy, last.snap, paths!)
    ) {
      cp.push(...paths!);
      snap[key] = last.snap[key];
    } else {
      left = 1e6;
      snap[key] = deepClone(raw, cp, key, last?.snap[key]);
    }
  }
  for (const key of ck) {
    const value = readComputed(() => proxy[key]);
    snap[key] = all ? deepClone(value, cp, key, undefined, true) : value;
    cp.push([key]);
  }
  own = outer;
  return { snap, raws, cp, gen: ctx[STORE_GEN] };
}

/** Puts the old object in place of each part of `next` that is the same. Changes `next`. */
function share(next: any, prev: any, done = new Set()): any {
  if (isData(next) && !done.has(next)) {
    if (same(next, prev, 0, new Map())) return prev;
    done.add(next);
    for (const key in next) next[key] = share(next[key], prev?.[key], done);
  }
  return next;
}

/**
 * Transforms a store into a plain JSON object with computed values resolved.
 *
 * jods stores (branded with STORE_CTX) cache against STORE_GEN and reuse
 * unchanged nested snapshots after shallow writes. Nested writes mark all
 * nested keys. json() rebuilds each top-level key that had a nested change
 * and reuses unchanged snapshots. Stores with computed() keep the cached
 * root on a STORE_GEN hit and re-read only tracked computed paths.
 * With another store inside, every call reads everything, and then gives back the
 * old object for each part that is the same, until no store is inside any more.
 * Treat snapshots as read-only.
 */
export function json<T extends StoreState>(
  storeOrState: T | (T & Store<T>)
): T {
  const ctx: Ctx | undefined = (storeOrState as any)?.[STORE_CTX];
  if (ctx) {
    const c: any = getCurrentSubscriber(); // c: currentSubscriber
    if (c) {
      c.__g = 1; // __g: global dependency flag
      if (!c._j) Reflect.ownKeys(ctx.proxy); // tracks the key list; _j: jods store tracker
      if ((ctx as any).cbMap.get(c) === c) {
        c.rec = 1; // rec: recorded own-store dependency
        (ctx as any).globals.add(c);
      }
    }
    // `ctx.proxy`, not the argument: read through another store, this one is
    // another object, and both would clear the one STORE_NESTED mark.
    const cached = storeSnapshots.get(ctx.proxy);
    const held = cached?.cp.held;
    if (
      !ctx[STORE_QUIET] &&
      cached &&
      !held &&
      cached.gen === ctx[STORE_GEN] &&
      unchanged(ctx.proxy, cached.snap, cached.cp)
    ) {
      if (c) for (const signal of ctx.signals.values()) signal[0]();
      return cached.snap;
    }
    let made = build(ctx, held ? undefined : cached, held);
    if (made.cp.held && !held) made = build(ctx, undefined, true);
    if (made.cp.all) made.snap = share(made.snap, cached?.snap);
    storeSnapshots.set(ctx.proxy, made);
    return made.snap;
  }

  const source =
    typeof (storeOrState as Store<T>)?.getState === "function"
      ? (storeOrState as Store<T>).getState()
      : storeOrState;
  const outer = own;
  own = undefined;
  const copy = deepClone(source, []);
  own = outer;
  return copy;
}
