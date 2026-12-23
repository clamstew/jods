import { json } from "../json";
import { onUpdate } from "../life-cycle/on-update";
import { debug } from "../utils/debug";
import { isComputed } from "../core/computed-value";
import { STORE_CTX } from "../core/store/store-meta";
import type { Store } from "../core/store";
import type {
  PersistStorage,
  PersistOptions,
  VersionedState,
  PersistOperation,
  PersistMeta,
} from "./types";
import {
  applySecurityFiltering,
  filterValue,
  shouldPersistProperty,
} from "./security";
import { saveStateToStorage } from "./storage"; // Import from local storage.ts

/**
 * Symbol used to track which stores are being persisted.
 * Metadata itself lives in `persistMeta` so the store proxy is never mutated.
 */
const PERSIST_SYMBOL = Symbol();

/** Shared across mixed ESM/CJS copies of jods/persist. */
const PERSIST_META_KEY = /*#__PURE__*/ Symbol.for("jods.persist.meta");

const persistMeta: WeakMap<object, PersistMeta> = ((
  globalThis as Record<PropertyKey, unknown>
)[PERSIST_META_KEY] ??= new WeakMap()) as WeakMap<object, PersistMeta>; // persistMeta: persisted-store metadata

/** Legacy string key written when `Symbol()` was coerced by the store proxy. */
const LEGACY_META_KEY = "Symbol()";

/**
 * Default error handler that logs to debug
 */
export function defaultErrorHandler(
  error: Error,
  operation: PersistOperation,
): void {
  debug.error("persist", `Error during ${operation} operation:`, error);
}

function rawTarget(value: any): any {
  return value?.__isProxy ? value.__raw : value; // __isProxy: nested proxy marker; __raw: raw nested value
}

/** Skip prototype-mutating keys when rehydrating untrusted persisted JSON. */
function isUnsafePersistKey(key: string): boolean {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}

function isPlainDataObject(value: any): value is Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value); // proto: object prototype
  return proto === Object.prototype || proto === null;
}

function isComputedKey(target: any, key: string): boolean {
  if (!target || typeof target !== "object") return false;
  const ctx = target[STORE_CTX]; // ctx: store subscription context
  if (ctx) return !!ctx.ck?.has?.(key); // ck: definedComputedKeys
  return isComputed(rawTarget(target)?.[key]);
}

function hasComputedInRaw(
  value: any,
  seen: WeakSet<object> = new WeakSet(),
  memo?: WeakMap<object, boolean>, // memo: cached subtree computed flags
): boolean {
  if (typeof value === "function") return isComputed(value);
  if (!value || typeof value !== "object") return false;

  const raw = rawTarget(value);
  if (!raw || typeof raw !== "object" || seen.has(raw)) return false;
  if (memo) {
    const cached = memo.get(raw);
    if (cached !== undefined) return cached;
  }
  seen.add(raw);

  let found = false;
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      if (hasComputedInRaw(raw[i], seen, memo)) {
        found = true;
        break;
      }
    }
  } else {
    for (const key in raw) {
      if (
        Object.prototype.hasOwnProperty.call(raw, key) &&
        hasComputedInRaw(raw[key], seen, memo)
      ) {
        found = true;
        break;
      }
    }
  }
  memo?.set(raw, found);
  return found;
}

function storeHasComputed(store: Store<any>): boolean {
  const ctx = (store as any)[STORE_CTX]; // ctx: store subscription context
  if (ctx?.ck?.size) return true; // ck: definedComputedKeys
  if (ctx?.signals) {
    for (const signal of ctx.signals.values()) {
      if (hasComputedInRaw(signal[0]())) return true;
    }
    return false;
  }
  return hasComputedInRaw(store.getState());
}

function liveHasComputed(
  live: any,
  memo: WeakMap<object, boolean>, // memo: cached subtree computed flags
): boolean {
  if (!live || typeof live !== "object") return false;

  const ctx = live[STORE_CTX]; // ctx: store subscription context
  if (ctx) return storeHasComputed(live);

  const raw = rawTarget(live);
  if (!raw || typeof raw !== "object") return false;
  const cached = memo.get(raw);
  if (cached !== undefined) return cached;
  return hasComputedInRaw(raw, new WeakSet(), memo);
}

function clonePersistedValue(value: any): any {
  if (typeof structuredClone !== "function") return value;
  try {
    return structuredClone(value);
  } catch {
    return value;
  }
}

function omitComputedFromSnapshot(snapshot: any, raw: any): any {
  if (Array.isArray(snapshot)) {
    const rawArr = Array.isArray(raw) ? raw : [];
    return snapshot.map((item, index) =>
      omitComputedFromSnapshot(item, rawArr[index]),
    );
  }
  if (!isPlainDataObject(snapshot)) return snapshot;

  const result: Record<string, any> = {};
  const rawObj = raw && typeof raw === "object" ? rawTarget(raw) : undefined;
  for (const key of Object.keys(snapshot)) {
    if (key === LEGACY_META_KEY || isUnsafePersistKey(key)) continue;
    if (rawObj && isComputed(rawObj[key])) continue;
    result[key] = omitComputedFromSnapshot(snapshot[key], rawObj?.[key]);
  }
  return result;
}

function snapshotStoreState(store: Store<any>): any {
  const snap = json(store);
  if (!storeHasComputed(store)) return snap;
  const ctx = (store as any)[STORE_CTX]; // ctx: store subscription context
  if (!ctx?.signals) return omitComputedFromSnapshot(snap, store.getState());

  const raw: Record<string, any> = {};
  for (const [key, signal] of ctx.signals) {
    if (!(signal[0] as any).__del) raw[key] = signal[0](); // __del: deleted tombstone
  }
  return omitComputedFromSnapshot(snap, raw);
}

/**
 * Write `next` to `live[key]`. An object or list that holds `computed()` values
 * is updated in place, so those survive; anything else is replaced.
 */
function assign(
  live: any,
  key: string | number,
  next: any,
  memo: WeakMap<object, boolean> | undefined,
): void {
  const current = live[key];
  if (
    memo &&
    (Array.isArray(next)
      ? Array.isArray(current)
      : isPlainDataObject(next) && !Array.isArray(current)) &&
    liveHasComputed(current, memo)
  ) {
    if (Array.isArray(next)) {
      next.forEach((item, i) => assign(current, i, item, memo));
      if (current.length > next.length) current.length = next.length;
    } else assignKeys(current, next, memo);
  } else live[key] = clonePersistedValue(next);
}

function assignKeys(
  live: any,
  data: Record<string, any>,
  memo: WeakMap<object, boolean> | undefined, // memo: computed flags, or none when nothing is computed
  skip?: (key: string) => boolean,
): void {
  for (const key of Object.keys(data))
    if (
      key !== LEGACY_META_KEY &&
      !isUnsafePersistKey(key) &&
      !skip?.(key) &&
      !(memo && isComputedKey(live, key))
    )
      assign(live, key, data[key], memo);
}

/**
 * Apply loaded data to stores. With several, each key goes to the first store
 * that has it.
 */
export function applyLoadedData<T>(
  data: VersionedState<T>,
  stores: Store<any>[],
): void {
  if (!data || typeof data !== "object") return;
  const memo = stores.some(storeHasComputed)
    ? new WeakMap<object, boolean>()
    : undefined;
  for (const store of stores)
    assignKeys(
      store,
      data,
      memo,
      (key) =>
        key === "version" ||
        (stores.length > 1 && stores.find((s) => key in s) !== store),
    );
}

/**
 * Set up subscriptions to all stores
 */
export function setupSubscriptions<T>(
  stores: Store<any>[],
  save: (state: VersionedState<T>) => void,
): (() => void)[] {
  const unsubscribes = stores.map((store) => {
    return onUpdate(store, () => {
      const combinedState = getCombinedState(stores);
      save(combinedState as VersionedState<T>);
    });
  });

  return unsubscribes;
}

/**
 * Get combined state from all stores
 */
export function getCombinedState<T>(stores: Store<any>[]): T {
  // For a single store, just use its state
  if (stores.length === 1) {
    return snapshotStoreState(stores[0]);
  }

  // For multiple stores, combine their states
  const combinedState: Record<string, any> = {};
  for (const storeItem of stores) {
    const storeState = snapshotStoreState(storeItem);
    // Check for property name collisions
    for (const key in storeState) {
      if (Object.prototype.hasOwnProperty.call(combinedState, key)) {
        debug.warn(
          "persist",
          `Property "${key}" exists in multiple stores and may be overwritten`,
        );
      }
    }
    Object.assign(combinedState, storeState);
  }

  return combinedState as unknown as T;
}

/**
 * Create a debounced save function for persisting state
 */
export function createDebouncedSave<T>(
  storage: PersistStorage,
  key: string,
  options: PersistOptions<T>,
  handleError: (err: Error, op: PersistOperation) => void,
  stores: Store<any>[],
): ((state: VersionedState<T>) => void) & { flush: () => void } {
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingState: VersionedState<T> | null = null;
  const debounceMs = options.debounceMs ?? options.throttleMs ?? 100;
  const serialize = options.serialize ?? JSON.stringify;

  // Runs once per save, not once per write
  const prepare = (state: VersionedState<T>): VersionedState<T> => {
    // For single store, use it for security filtering
    if (stores.length === 1) {
      state = applySecurityFiltering(state, options, stores[0]);
    } else {
      // Each key is filtered by the rules of the store that owns it
      const filteredState: Record<string, any> = {};
      const snapshots = stores.map((store) => json(store));
      for (const key of Object.keys(state)) {
        const ownerStore =
          stores[snapshots.findLastIndex((snap) => Object.hasOwn(snap, key))];
        if (
          key === "version" ||
          shouldPersistProperty(key, state[key], [], options, ownerStore)
        )
          filteredState[key] = filterValue(
            state[key],
            [key],
            options,
            ownerStore,
          );
      }

      state = filteredState as VersionedState<T>;
    }

    // Apply partial selector if provided
    if (options.partial) {
      state = options.partial(state) as VersionedState<T>;
    }

    // Add version if specified. A copy, because json() caches its snapshot.
    return options.version === undefined
      ? state
      : { ...state, version: options.version };
  };

  const flush = (): void => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    if (pendingState === null) return;

    let stateToSave = pendingState;
    pendingState = null;
    try {
      stateToSave = prepare(stateToSave);
    } catch (err) {
      handleError(err as Error, "save");
      return;
    }

    saveStateToStorage(storage, key, stateToSave, serialize, handleError);
  };

  const schedule = (state: VersionedState<T>): void => {
    pendingState = state;

    if (saveTimer) {
      clearTimeout(saveTimer);
    }

    saveTimer = setTimeout(flush, debounceMs);
  };

  return Object.assign(schedule, { flush });
}

/**
 * Mark stores as being persisted
 */
export function markStoresAsPersisted(
  stores: Store<any>[],
  key: string,
  storage: PersistStorage,
): void {
  for (const store of stores) {
    persistMeta.set(store as object, {
      key,
      storage,
    });
  }
}

/**
 * Remove persistence markers from stores
 */
export function unmarkStoresAsPersisted(stores: Store<any>[]): void {
  for (const store of stores) {
    persistMeta.delete(store as object);
  }
}

/**
 * Type guard to check if a value is a PersistStorage implementation
 */
export function isPersistStorage(value: unknown): value is PersistStorage {
  return (
    typeof value === "object" &&
    value !== null &&
    "getItem" in value &&
    "setItem" in value &&
    typeof (value as PersistStorage).getItem === "function" &&
    typeof (value as PersistStorage).setItem === "function"
  );
}

/**
 * Type guard to check if a store is being persisted
 */
export function isPersisted(store: unknown): boolean {
  return (
    typeof store === "object" &&
    store !== null &&
    persistMeta.has(store as object)
  );
}

/**
 * Get persistence metadata from a store if it exists
 * Used internally by helper functions like clearPersisted
 */
export function getPersistMeta(store: unknown): PersistMeta | undefined {
  if (!isPersisted(store)) return undefined;
  return persistMeta.get(store as object);
}

/**
 * Export PERSIST_SYMBOL for use in core.ts or other modules if needed.
 */
export { PERSIST_SYMBOL };
