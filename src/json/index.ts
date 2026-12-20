import { isComputed } from "../core/computed-value";
import { Store, StoreState } from "../core/store";
import { getCurrentSubscriber } from "../core/store/signal";
import { STORE_CTX, STORE_GEN, STORE_NESTED, STORE_QUIET } from "../core/store/store-meta";

type Ctx = { // Ctx: store subscription context
  [STORE_GEN]?: number;
  [STORE_NESTED]?: string | true;
  [STORE_QUIET]?: boolean;
  signals: Map<string, { 0: () => any }>;
  ck: Set<string>; // ck: definedComputedKeys
  proxy: any;
};

/** Cached root snapshot per store. */
const storeSnapshots = new WeakMap<object, { gen: number; snap: any }>();

/** Last raw top-level values (reference-equality structural sharing). */
const lastRaws = new WeakMap<object, Map<string, any>>();

function deepClone(obj: any, visited = new WeakMap<object, any>()): any {
  if (obj === null || typeof obj !== "object") return obj;
  if (visited.has(obj)) return visited.get(obj);

  const result: any = Array.isArray(obj) ? [] : {};
  visited.set(obj, result);

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) result[i] = deepClone(obj[i], visited);
    return result;
  }

  for (const key in obj) {
    const value = obj[key];
    if (isComputed(value)) result[key] = value();
    else if (value !== null && typeof value === "object")
      result[key] = deepClone(value, visited);
    else result[key] = value;
  }
  return result;
}

function sameSnapshot(a: any, b: any, seen?: WeakMap<object, any>): boolean {
  if (a === b) return true;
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

function buildStoreSnapshot(ctx: Ctx, prev: any): any {
  const { signals, ck, proxy } = ctx;
  const nested = ctx[STORE_NESTED];
  ctx[STORE_NESTED] = undefined;

  let raws = lastRaws.get(proxy); // raws: last raw top-level values
  if (!raws) {
    raws = new Map();
    lastRaws.set(proxy, raws);
  }

  const next: any = {};
  for (const [key, signal] of signals) {
    if (ck.has(key)) continue;
    const raw = signal[0]();
    if (raw !== null && typeof raw === "object") {
      if (nested === true) {
        const cloned = deepClone(raw);
        next[key] = prev && sameSnapshot(prev[key], cloned) ? prev[key] : cloned;
      } else {
        const rebuild = nested === key || raws.get(key) !== raw;
        next[key] = prev && !rebuild ? prev[key] : deepClone(raw);
      }
    } else {
      next[key] = raw;
    }
    raws.set(key, raw);
  }
  for (const key of ck) {
    next[key] = proxy[key];
  }
  for (const key of raws.keys()) {
    if (!(key in next) && !ck.has(key)) raws.delete(key);
  }
  return next;
}

/**
 * Transforms a store into a plain JSON object with computed values resolved.
 *
 * jods stores (branded with STORE_CTX) cache against STORE_GEN and reuse
 * unchanged nested snapshots after shallow writes. Nested writes mark all
 * nested keys. json() rebuilds each top-level key that had a nested change
 * and reuses unchanged snapshots. Treat snapshots as read-only.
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
      // Paint bags restore globals per store (`cbMap` identity).
      if ((ctx as any).cbMap.get(c) === c) {
        c.rec = 1; // rec: recorded own-store dependency
        (ctx as any).globals.add(c);
      }
    }
    const storeRef = storeOrState as object;
    const gen = ctx[STORE_GEN] ?? 0;
    const cached = storeSnapshots.get(storeRef);
    // Skip cache while THIS store is mid-batch (gen bumps once at flush).
    if (!ctx[STORE_QUIET] && cached && cached.gen === gen) {
      if (c) for (const signal of ctx.signals.values()) signal[0]();
      return cached.snap as T;
    }

    const snap = buildStoreSnapshot(ctx, cached?.snap);
    storeSnapshots.set(storeRef, { gen, snap });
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
