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
type Snap = { gen: number; snap: any; cp?: Path[] }; // Snap: cached json() snapshot; cp: computedPaths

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

function deepClone(obj: any, vis = new WeakMap(), cp?: Path[], path?: Path): any { // vis: visited clone map
  if (obj === null || typeof obj !== "object") return obj;
  if (vis.has(obj)) return vis.get(obj);
  const out: any = Array.isArray(obj) ? [] : {}; // out: cloned object
  vis.set(obj, out);
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++)
      out[i] = deepClone(obj[i], vis, cp, cp ? path!.concat(i) : path);
    return out;
  }
  for (const key in obj) {
    const value = obj[key];
    if (isComputed(value)) {
      if (cp) cp.push(path ? path.concat(key) : [key]);
      out[key] = readComputed(() => value());
    } else if (value !== null && typeof value === "object")
      out[key] = deepClone(value, vis, cp, cp ? (path ? path.concat(key) : [key]) : path);
    else out[key] = value;
  }
  return out;
}

function sameSnapshot(a: any, b: any, seen?: WeakMap<object, any>): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  seen ??= new WeakMap();
  if (seen.get(a) === b) return true;
  seen.set(a, b);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) {
    if (!Object.prototype.hasOwnProperty.call(b, k) || !sameSnapshot(a[k], b[k], seen))
      return false;
  }
  return true;
}

function at(root: any, path: Path): any { // at: value at computed path
  for (let i = 0; i < path.length; i++) root = root[path[i]];
  return root;
}

function cloneAlong(root: any, path: Path, value: any): any {
  const next = Array.isArray(root) ? root.slice() : { ...root };
  let dst = next, src = root;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i], cur = src[k];
    if (dst[k] === cur) dst[k] = Array.isArray(cur) ? cur.slice() : { ...cur };
    dst = dst[k];
    src = cur;
  }
  dst[path[path.length - 1]] = value;
  return next;
}

function refreshComputed(proxy: any, cached: Snap): any {
  let snap = cached.snap;
  const ch: [Path, any][] = []; // ch: changed computed paths
  readComputed(() => {
    for (const path of cached.cp!) {
      const value = at(proxy, path);
      if (!Object.is(value, at(snap, path))) ch.push([path, value]);
    }
  });
  if (!ch.length) return snap;
  for (const [path, value] of ch) snap = cloneAlong(snap, path, value);
  cached.snap = snap;
  return snap;
}

function nestedComputed(cp: Path[] | undefined, key: string): boolean {
  if (cp) for (const p of cp) if (p[0] === key && p.length > 1) return true;
  return false;
}

function buildStoreSnapshot(ctx: Ctx, prev: any, prevCp: Path[] | undefined, cp: Path[]): any {
  const { signals, ck, proxy } = ctx;
  const nested = ctx[STORE_NESTED];
  ctx[STORE_NESTED] = undefined;
  let raws = lastRaws.get(proxy); // raws: last raw top-level values
  if (!raws) lastRaws.set(proxy, (raws = new Map()));
  const next: any = {};
  for (const [key, signal] of signals) {
    if (ck.has(key) || (signal[0] as any).__del) continue; // __del: deleted tombstone
    const raw = signal[0]();
    if (raw !== null && typeof raw === "object") {
      if (nestedComputed(prevCp, key) || nested === true) {
        const cloned = deepClone(raw, new WeakMap(), cp, [key]);
        next[key] = prev && sameSnapshot(prev[key], cloned) ? prev[key] : cloned;
      } else if (prev && nested !== key && raws.get(key) === raw) {
        next[key] = prev[key];
        if (prevCp) for (const p of prevCp) if (p[0] === key) cp.push(p);
      } else next[key] = deepClone(raw, new WeakMap(), cp, [key]);
    } else next[key] = raw;
    raws.set(key, raw);
  }
  for (const key of ck) {
    cp.push([key]);
    next[key] = readComputed(() => proxy[key]);
  }
  for (const key of raws.keys()) if (!(key in next) && !ck.has(key)) raws.delete(key);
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
    const storeRef = storeOrState as object;
    const gen = ctx[STORE_GEN] ?? 0;
    const cached = storeSnapshots.get(storeRef);
    if (!ctx[STORE_QUIET] && cached && cached.gen === gen) {
      if (c) for (const signal of ctx.signals.values()) signal[0]();
      return (cached.cp ? refreshComputed(ctx.proxy, cached) : cached.snap) as T;
    }
    const cp: Path[] = []; // cp: computedPaths
    const snap = buildStoreSnapshot(ctx, cached?.snap, cached?.cp, cp);
    storeSnapshots.set(storeRef, { gen, snap, cp: cp.length ? cp : undefined });
    return snap as T;
  }

  const source =
    storeOrState &&
    typeof storeOrState === "object" &&
    typeof (storeOrState as Store<T>).getState === "function"
      ? (storeOrState as Store<T>).getState()
      : storeOrState;
  return deepClone(source) as T;
}
