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

type Snap = { // Snap: cached json() snapshot
  gen: number;
  snap: any;
  hc: number; // hc: hasComputed
  nck: Set<string>; // nck: nestedComputedKeys
};

/** Cached root snapshot per store. */
const storeSnapshots = new WeakMap<object, Snap>();

/** Last raw top-level values (reference-equality structural sharing). */
const lastRaws = new WeakMap<object, Map<string, any>>();

/** Evaluate a computed without attaching the outer subscriber. */
function readComputed(read: () => any): any {
  const prev = getCurrentSubscriber();
  if (prev) setCurrentSubscriber(null);
  try {
    return read();
  } finally {
    if (prev) setCurrentSubscriber(prev);
  }
}

function deepClone(
  obj: any,
  visited = new WeakMap<object, any>(),
  onComputed?: () => void
): any {
  if (obj === null || typeof obj !== "object") return obj;
  if (visited.has(obj)) return visited.get(obj);

  const result: any = Array.isArray(obj) ? [] : {};
  visited.set(obj, result);

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++)
      result[i] = deepClone(obj[i], visited, onComputed);
    return result;
  }

  for (const key in obj) {
    const value = obj[key];
    if (isComputed(value)) {
      onComputed?.();
      result[key] = readComputed(() => value());
    } else if (value !== null && typeof value === "object")
      result[key] = deepClone(value, visited, onComputed);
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

function cloneTracked(
  key: string,
  raw: any,
  nck: Set<string> // nck: nestedComputedKeys
): any {
  let found = 0; // found: nested computed in this root
  const cloned = deepClone(raw, new WeakMap(), () => {
    found = 1;
  });
  if (found) nck.add(key);
  else nck.delete(key);
  return cloned;
}

function buildStoreSnapshot(ctx: Ctx, prev: any, nck: Set<string>): any {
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
      // Nested computeds can change when only a foreign store writes, so
      // those roots cannot reuse the previous snapshot by raw identity.
      if (nck.has(key) || nested === true) {
        const cloned = cloneTracked(key, raw, nck);
        next[key] = prev && sameSnapshot(prev[key], cloned) ? prev[key] : cloned;
      } else {
        const rebuild = nested === key || raws.get(key) !== raw;
        next[key] = prev && !rebuild ? prev[key] : cloneTracked(key, raw, nck);
      }
    } else {
      next[key] = raw;
      nck.delete(key);
    }
    raws.set(key, raw);
  }
  for (const key of ck) {
    next[key] = readComputed(() => proxy[key]);
  }
  for (const key of raws.keys()) {
    if (!(key in next) && !ck.has(key)) {
      raws.delete(key);
      nck.delete(key);
    }
  }
  return next;
}

/**
 * Transforms a store into a plain JSON object with computed values resolved.
 *
 * jods stores (branded with STORE_CTX) cache against STORE_GEN and reuse
 * unchanged nested snapshots after shallow writes. Nested writes mark all
 * nested keys. json() rebuilds each top-level key that had a nested change
 * and reuses unchanged snapshots. Stores with computed() skip the O(1) cache
 * hit so cross-store values stay fresh when only a foreign store changed.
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
    // Plain stores keep the O(1) STORE_GEN hit; computed stores re-read.
    if (!ctx[STORE_QUIET] && cached && cached.gen === gen && !cached.hc) {
      if (c) for (const signal of ctx.signals.values()) signal[0]();
      return cached.snap as T;
    }

    const nck = cached?.nck ?? new Set<string>(); // nck: nestedComputedKeys
    const snap = buildStoreSnapshot(ctx, cached?.snap, nck);
    storeSnapshots.set(storeRef, {
      gen,
      snap,
      hc: ctx.ck.size || nck.size ? 1 : 0, // hc: hasComputed
      nck,
    });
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
