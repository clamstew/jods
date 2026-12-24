import { isComputed } from "../core/computed-value";
import { Store, StoreState } from "../core/store";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../core/store/signal";
import { STORE_CTX, STORE_GEN, STORE_NESTED, STORE_OWN, STORE_QUIET } from "../core/store/store-meta";

type Ctx = { // Ctx: store subscription context
  [STORE_GEN]?: number;
  [STORE_NESTED]?: string | true;
  [STORE_QUIET]?: boolean;
  signals: Map<string, { 0: () => any }>;
  ck: Set<string>; // ck: definedComputedKeys
  proxy: any;
};

type Path = (string | number)[]; // Path: computed slot path
type Paths = Path[] & { // Paths: computedPaths of one build
  own?: Ctx; // own: the store that json() reads
  homes?: WeakMap<object, string>; // homes: the root key each object was found under
  key?: string; // key: root key that is read now
  shared?: boolean; // shared: something was found under two root keys
  others?: Map<object, any>; // others: copies of other stores inside, and of their parts
};
type Snap = { gen: number; snap: any; cp?: Paths; homes?: Paths["homes"]; shared?: boolean }; // Snap: cached json() snapshot; cp: computedPaths

const storeSnapshots = new WeakMap<object, Snap>();
const lastRaws = new WeakMap<object, Map<string, any>>();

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

/** A store, or a part of another one: it can change without telling the key it is in. */
const isOther = (obj: any, cp?: Paths): boolean => {
  const own = obj[STORE_OWN];
  return own && cp && (own !== cp.own || obj[STORE_CTX]);
};

/** Note where `obj` is. A write through one place marks only that root key. */
function note(obj: any, cp: Paths): void {
  obj = obj.__raw || obj; // __raw: raw nested value
  const home = cp.homes!.get(obj);
  if (home === undefined) cp.homes!.set(obj, cp.key!);
  else if (home !== cp.key) cp.shared = true;
}

/**
 * True when `prev` is still an exact snapshot of `obj`. Nothing is allocated.
 * Computed values, very deep (maybe cyclic) data and an empty budget answer
 * false: the caller then clones, which handles all three.
 */
function same(obj: any, prev: any, depth: number, cp?: Paths): boolean {
  // Without `cp`, both are snapshots.
  if (obj === null || typeof obj !== "object" || (!cp && obj === prev)) return Object.is(obj, prev) && !isComputed(obj);
  if (!prev || typeof prev !== "object" || isOther(obj, cp) || --left < 0) return false;
  if (cp) note(obj, cp);
  if (depth > 199) return !!(left = 0);
  if (Array.isArray(obj)) {
    let i = obj.length;
    if (!Array.isArray(prev) || prev.length !== i) return false;
    while (i--) if (!same(obj[i], prev[i], depth + 1, cp)) return false;
    return true;
  }
  if (Array.isArray(prev)) return false;
  const keys = Object.keys(prev);
  let n = 0; // n: keys matched so far; order counts, JSON text shows it
  for (const key in obj)
    if (keys[n++] !== key || !same(obj[key], prev[key], depth + 1, cp)) return false;
  // A date has no keys, so it would look like `{}`. Its snapshot is a string.
  return n === keys.length && !(!n && obj instanceof Date);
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
  if (isOther(obj, cp) || (cp && vis === cp.others)) {
    vis = cp!.others ||= new Map(); // one copy for each call
    obj = obj[STORE_CTX]?.proxy || obj; // a store read through two others is two proxies
  }
  if (vis.has(obj)) return vis.get(obj);
  if (cp && vis !== cp.others) note(obj, cp);
  const arr = Array.isArray(obj);
  const out: any = arr ? [] : {}; // out: cloned object
  vis.set(obj, out);
  const put = (key: any, value: any): void => {
    if (value !== null && typeof value === "object") {
      const old = prev?.[key]; // old: last snapshot of this slot
      value =
        old && same(value, old, 0, cp)
          ? old
          : deepClone(value, vis, cp, cp && path!.concat(key), old);
    } else if (!arr && isComputed(value)) {
      if (cp) cp.push(path!.concat(key));
      value = readComputed(() => value());
    }
    out[key] = value;
  };
  if (arr) for (let i = 0; i < obj.length; i++) put(i, obj[i]);
  else for (const key in obj) put(key, obj[key]);
  return out;
}

const at = (root: any, path: Path): any => // at: value at computed path
  path.reduce((value, key) => value?.[key], root);

function cloneAlong(root: any, path: Path, value: any, i = 0): any {
  const next = Array.isArray(root) ? root.slice() : { ...root };
  const k = path[i++];
  next[k] = i < path.length ? cloneAlong(root[k], path, value, i) : value;
  return next;
}

function refreshComputed(proxy: any, cached: Snap): any {
  const snap = cached.snap;
  const ch: [Path, any][] = []; // ch: changed computed paths
  readComputed(() => {
    for (const path of cached.cp!) {
      const value = at(proxy, path);
      if (!Object.is(value, at(snap, path))) ch.push([path, value]);
    }
  });
  for (const [path, value] of ch)
    cached.snap = cloneAlong(cached.snap, path, value);
  return cached.snap;
}

function buildStoreSnapshot(ctx: Ctx, prev: any, prevCp: Path[] | undefined, cp: Paths): any {
  const { signals, ck, proxy } = ctx;
  const nested = ctx[STORE_NESTED];
  ctx[STORE_NESTED] = undefined;
  const seen = lastRaws.get(proxy); // seen: raw top-level values of the last build
  const raws = new Map<string, any>();
  lastRaws.set(proxy, raws);
  const next: any = {};
  for (const [key, signal] of signals) {
    if (ck.has(key) || (signal[0] as any).__del) continue; // __del: deleted tombstone
    const raw = signal[0]();
    if (raw !== null && typeof raw === "object") {
      if (
        prev &&
        nested !== true &&
        nested !== key &&
        seen!.get(key) === raw &&
        !prevCp?.some((p) => p[0] === key && p.length > 1)
      ) {
        next[key] = prev[key];
      } else {
        const old = prev?.[key]; // old: last snapshot of this root key
        left = 1e6;
        cp.key = key;
        next[key] =
          old && same(raw, old, 0, cp)
            ? old
            : deepClone(raw, undefined, cp, [key], old);
      }
    } else next[key] = raw;
    raws.set(key, raw);
  }
  for (const key of ck) {
    cp.push([key]);
    next[key] = readComputed(() => proxy[key]);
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
    const storeRef = ctx.proxy; // through another store, the argument is another object
    const gen = ctx[STORE_GEN] ?? 0;
    const cached = storeSnapshots.get(storeRef);
    if (!ctx[STORE_QUIET] && cached && cached.gen === gen) {
      if (c) for (const signal of ctx.signals.values()) signal[0]();
      return refreshComputed(ctx.proxy, cached) as T;
    }
    const cp: Paths = []; // cp: computedPaths
    cp.own = ctx;
    // Another store inside: no cache can be trusted, so read everything.
    if (cached?.gen === -1 || cached?.shared) ctx[STORE_NESTED] = true;
    const old = cached?.snap;
    const all = !cached || ctx[STORE_NESTED] === true;
    cp.homes = all ? new WeakMap() : cached!.homes;
    let snap = buildStoreSnapshot(ctx, old, cached?.cp, cp);
    // A row under two root keys: a write marked only one of them, so read all.
    if (cp.shared && !all) {
      ctx[STORE_NESTED] = true;
      cp.length = 0;
      cp.others = cp.shared = undefined;
      cp.homes = new WeakMap();
      snap = buildStoreSnapshot(ctx, old, cached!.cp, cp);
    }
    left = 1e6;
    if (
      cp.others &&
      cp.every((path) => Object.is(at(snap, path), at(old, path))) &&
      same(snap, old, 0)
    )
      snap = old;
    // A copy of `cp`, so that it keeps no other store alive.
    storeSnapshots.set(storeRef, { gen: cp.others ? -1 : gen, snap, cp: [...cp], homes: cp.homes, shared: cp.shared });
    return snap as T;
  }

  const source =
    typeof (storeOrState as Store<T>)?.getState === "function"
      ? (storeOrState as Store<T>).getState()
      : storeOrState;
  return deepClone(source) as T;
}
