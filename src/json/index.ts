import { isComputed } from "../core/computed-value";
import { Store, StoreState } from "../core/store";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../core/store/signal";
import { STORE_CTX, STORE_GEN, STORE_NESTED, STORE_QUIET } from "../core/store/store-meta";

type Ctx = { // Ctx: store subscription context
  [STORE_GEN]?: number;
  [STORE_NESTED]?: string | true;
  [STORE_QUIET]?: boolean;
  signals: Map<string, { 0: () => any }>;
  ck: Set<string>; // ck: definedComputedKeys
  proxy: any;
};

type Path = (string | number)[]; // Path: computed slot path
type Paths = Path[] & { held?: boolean }; // Paths: computedPaths; held: found a store inside
type Snap = { // Snap: cached json() snapshot
  gen?: number;
  snap: any;
  raws: Map<string, any>; // raws: raw top-level values it was made from
  cp?: Paths; // None: a store was found inside, so every call reads everything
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

// Values same() may still compare for this root key. Cyclic or heavily shared
// data would otherwise be walked again on every path that leads to it.
let left = 0;

/** True for another store, or a part of one. It can change without telling this store. */
const isStore = (obj: any): boolean => obj[STORE_CTX] || obj.__isProxy; // __isProxy: nested proxy marker

/**
 * True when `prev` is still an exact snapshot of `obj`. Nothing is allocated.
 * Computed values, stores, very deep (maybe cyclic) data and an empty budget
 * answer false: the caller then clones, which handles all of them.
 */
function same(obj: any, prev: any, depth: number, pairs?: Map<any, Set<any>>): boolean {
  if (obj === null || typeof obj !== "object") return Object.is(obj, prev) && !isComputed(obj);
  // A date has no keys, so it would look like `{}`. Its snapshot is a string.
  if (!prev || typeof prev !== "object" || obj instanceof Date || isStore(obj) || --left < 0) return false;
  if (pairs) {
    const met = pairs.get(obj) ?? new Set();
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
 * Clone `obj`, reusing the direct children of `prev` (its last snapshot) that
 * still hold the same values. Values are compared, not tracked, so a reused
 * part cannot be stale.
 */
function deepClone(
  obj: any,
  vis = new Map<object, any>(), // vis: visited clone map
  cp?: Paths,
  path?: Path,
  prev?: any // prev: last snapshot of the same slot
): any {
  if (obj === null || typeof obj !== "object") return obj;
  // As in JSON.stringify(). A date has no keys, so a copy would be `{}`.
  if (obj instanceof Date) return obj.toJSON();
  if (vis.has(obj)) return vis.get(obj);
  if (cp) cp.held ||= isStore(obj);
  const arr = Array.isArray(obj);
  const out: any = arr ? [] : {}; // out: cloned object
  vis.set(obj, out);
  const put = (key: any, value: any): void => {
    const computed = !arr && isComputed(value);
    if (computed) value = readComputed(value);
    if (computed && cp) cp.push(path!.concat(key));
    else if (value && typeof value === "object") {
      const old = prev?.[key]; // old: last snapshot of this slot
      value =
        old && same(value, old, 0)
          ? old
          : deepClone(value, vis, cp, cp && path!.concat(key), old);
    }
    out[key] = value;
  };
  if (arr) for (let i = 0; i < obj.length; i++) put(i, obj[i]);
  else for (const key in obj) put(key, obj[key]);
  return out;
}

const at = (root: any, path: Path): any => // at: value at computed path
  path.reduce((value, key) => value[key], root);

/** Without `last` and `cp`, for a store with another inside: every object in `snap` is new. */
function build(ctx: Ctx, last?: Snap, cp?: Paths): Snap {
  const { signals, ck, proxy } = ctx;
  const nested = ctx[STORE_NESTED];
  ctx[STORE_NESTED] = undefined;
  const snap: any = {};
  const raws = new Map<string, any>();
  for (const [key, signal] of signals) {
    if (ck.has(key) || (signal[0] as any).__del) continue; // __del: deleted tombstone
    const raw = signal[0]();
    if (raw !== null && typeof raw === "object") {
      const old = last?.snap[key]; // old: last snapshot of this root key
      left = 1e6;
      snap[key] =
        old &&
        ((nested !== true &&
          nested !== key &&
          last!.raws.get(key) === raw &&
          !last!.cp!.some((p) => p[0] === key)) ||
          same(raw, old, 0))
          ? old
          : deepClone(raw, undefined, cp, [key], old);
    } else snap[key] = raw;
    raws.set(key, raw);
  }
  for (const key of ck) {
    snap[key] = readComputed(() => proxy[key]);
    if (cp) cp.push([key]);
    else snap[key] = deepClone(snap[key]);
  }
  return { gen: ctx[STORE_GEN], snap, raws, cp };
}

/**
 * Puts the old object in place of each part of `next` that did not change. It
 * writes into `next`, so every object there must be new.
 */
function share(next: any, prev: any, done = new Map<any, any>()): any {
  if (!next || typeof next !== "object") return next;
  if (!done.has(next)) {
    const equal = same(next, prev, 0, new Map());
    done.set(next, equal ? prev : next);
    if (!equal) for (const key in next) next[key] = share(next[key], prev?.[key], done);
  }
  return done.get(next);
}

/**
 * Transforms a store into a plain JSON object with computed values resolved.
 *
 * jods stores (branded with STORE_CTX) cache against STORE_GEN and reuse
 * unchanged nested snapshots after shallow writes. Nested writes mark all
 * nested keys. json() rebuilds each top-level key that had a nested change
 * and reuses unchanged snapshots. Stores with computed() keep the cached
 * root on a STORE_GEN hit and re-read only tracked computed paths.
 * With another store inside, nothing is reused by such marks: every call reads
 * everything and then gives back the old object for each part that is the same.
 * Treat snapshots as read-only.
 */
export function json<T extends StoreState>(
  storeOrState: T | (T & Store<T>)
): T {
  const ctx =
    storeOrState && typeof storeOrState === "object"
      ? ((storeOrState as any)[STORE_CTX] as Ctx | undefined)
      : undefined;

  if (ctx && ctx.signals) {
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
    if (
      !ctx[STORE_QUIET] &&
      cached?.cp &&
      cached.gen === ctx[STORE_GEN] &&
      cached.cp.every((path) => Object.is(readComputed(() => at(ctx.proxy, path)), at(cached.snap, path)))
    ) {
      if (c) for (const signal of ctx.signals.values()) signal[0]();
      return cached.snap;
    }
    let made = cached && !cached.cp ? build(ctx) : build(ctx, cached, []);
    if (made.cp?.held) made = build(ctx);
    if (!made.cp) made.snap = share(made.snap, cached?.snap);
    storeSnapshots.set(ctx.proxy, made);
    return made.snap;
  }

  const source =
    storeOrState &&
    typeof storeOrState === "object" &&
    typeof (storeOrState as Store<T>).getState === "function"
      ? (storeOrState as Store<T>).getState()
      : storeOrState;
  return deepClone(source, undefined, [], []) as T;
}
