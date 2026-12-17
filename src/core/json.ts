import { isComputed } from "./computed-value";
import { Store, StoreState } from "./store";
import {
  getVersion,
  isJodsStore as isRegisteredJodsStore,
  setBumpHook,
  STORE_BAG,
} from "./store/version";

/** Cached root snapshot per store. */
const storeSnapshots = new WeakMap<object, { v: number; s: any }>();

/** Cached snapshot per nested raw object. */
const nodeSnapshots = new WeakMap<object, { v: number; s: any }>();

/** Dirty top-level keys (`true` = full rebuild). */
const storeDirty = new WeakMap<object, Set<string> | true>();

// Track dirty keys only while this module is loaded (tree-shaken with json).
setBumpHook((obj, key) => {
  if (!isRegisteredJodsStore(obj)) return;
  const cur = storeDirty.get(obj);
  if (cur === true) return;
  if (key === undefined) {
    storeDirty.set(obj, true);
    return;
  }
  let set = cur;
  if (!set) {
    set = new Set();
    storeDirty.set(obj, set);
  }
  set.add(key);
});

function rawOf(value: any): any {
  return value && typeof value === "object" && value.__isProxy === true
    ? value.__raw
    : value;
}

function cloneWithSharing(obj: any, visited: WeakMap<object, any>): any {
  if (obj === null || typeof obj !== "object") return obj;
  if (visited.has(obj)) return visited.get(obj);

  const v = getVersion(obj);
  const cached = nodeSnapshots.get(obj);
  if (cached && cached.v === v) {
    visited.set(obj, cached.s);
    return cached.s;
  }

  const result: any = Array.isArray(obj) ? [] : {};
  visited.set(obj, result);

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const value = obj[i];
      if (isComputed(value)) result[i] = value();
      else if (value !== null && typeof value === "object")
        result[i] = cloneWithSharing(value, visited);
      else result[i] = value;
    }
  } else {
    for (const key in obj) {
      const value = obj[key];
      if (isComputed(value)) result[key] = value();
      else if (value !== null && typeof value === "object")
        result[key] = cloneWithSharing(value, visited);
      else result[key] = value;
    }
  }

  nodeSnapshots.set(obj, { v, s: result });
  return result;
}

function snapValue(value: any): any {
  if (value === null || typeof value !== "object") return value;
  if (isComputed(value)) return value();
  return cloneWithSharing(value, new WeakMap());
}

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

function buildStoreSnapshot(store: any, prev: any): any {
  const dirty = storeDirty.get(store);
  const bag = store[STORE_BAG] as
    | {
        signals: Map<string, { 0: () => any }>;
        computed: Set<string>;
      }
    | undefined;

  // Fast path: copy prior root, replace only dirty top-level keys via signals
  if (prev && dirty && dirty !== true && bag) {
    const { signals, computed } = bag;
    const next: any = {};
    for (const k in prev) {
      const p = prev[k];
      if (p !== null && typeof p === "object" && !dirty.has(k)) next[k] = p;
      else if (!dirty.has(k) && !computed.has(k)) next[k] = p;
    }
    for (const key of dirty) {
      if (computed.has(key)) continue;
      const signal = signals.get(key);
      if (!signal) {
        delete next[key];
        continue;
      }
      next[key] = snapValue(signal[0]());
    }
    for (const key of computed) {
      next[key] = store[key];
    }
    return next;
  }

  // Full rebuild from signals when available (avoids getState alloc)
  if (bag) {
    const visited = new WeakMap<object, any>();
    const next: any = {};
    for (const [key, signal] of bag.signals) {
      if (bag.computed.has(key)) continue;
      const raw = signal[0]();
      next[key] =
        raw !== null && typeof raw === "object"
          ? cloneWithSharing(raw, visited)
          : raw;
    }
    for (const key of bag.computed) {
      next[key] = store[key];
    }
    return next;
  }

  // Fallback (should not hit for registered stores)
  const visited = new WeakMap<object, any>();
  const next: any = {};
  for (const key in store) {
    const value = store[key];
    const raw = rawOf(value);
    next[key] =
      raw !== null && typeof raw === "object"
        ? cloneWithSharing(raw, visited)
        : value;
  }
  return next;
}

/**
 * Transforms a store into a plain JSON object with computed values resolved.
 * Handles circular references by creating references to already visited objects.
 *
 * When called with a registered jods store, snapshots are cached and use
 * structural sharing: unchanged nested objects keep the same identity across
 * `json()` calls. Treat snapshots as read-only — mutating a shared subtree can
 * affect later snapshots. Repeated `json(store)` with no writes returns the
 * same root object.
 *
 * Batch API methods are non-enumerable on the store target, so they do not
 * appear in snapshots.
 *
 * @param storeOrState - The store or state object to transform
 * @returns A plain JSON object
 */
export function json<T extends StoreState>(
  storeOrState: T | (T & Store<T>)
): T {
  if (isRegisteredJodsStore(storeOrState)) {
    const storeRef = storeOrState as object;
    const v = getVersion(storeRef);
    const cached = storeSnapshots.get(storeRef);
    if (cached && cached.v === v) return cached.s as T;

    const s = buildStoreSnapshot(storeOrState, cached?.s);
    storeSnapshots.set(storeRef, { v, s });
    storeDirty.set(storeRef, new Set());
    return s as T;
  }

  // FakeStore / plain object: one deep-clone path (getState when present)
  const source =
    storeOrState &&
    typeof storeOrState === "object" &&
    typeof (storeOrState as Store<T>).getState === "function"
      ? (storeOrState as Store<T>).getState()
      : storeOrState;

  return deepClone(source) as T;
}
