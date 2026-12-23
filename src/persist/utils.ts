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
  filterNestedObject,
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
  operation: PersistOperation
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
  memo?: WeakMap<object, boolean> // memo: cached subtree computed flags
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
  memo: WeakMap<object, boolean> // memo: cached subtree computed flags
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

function assignPersistedValue(
  target: Record<string, any>,
  key: string,
  value: any,
  retryRaw: boolean
): void {
  try {
    target[key] = clonePersistedValue(value);
  } catch (err) {
    debug.warn("persist", `Error assigning property ${key}:`, err);
    if (!retryRaw) return;
    target[key] = value;
  }
}

function omitComputedFromSnapshot(snapshot: any, raw: any): any {
  if (Array.isArray(snapshot)) {
    const rawArr = Array.isArray(raw) ? raw : [];
    return snapshot.map((item, index) =>
      omitComputedFromSnapshot(item, rawArr[index])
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

function mergeArray(
  incoming: any[],
  live: any[],
  memo: WeakMap<object, boolean>
): void {
  const nextLen = incoming.length;
  const shared = Math.min(live.length, nextLen);

  for (let i = 0; i < shared; i++) {
    const next = incoming[i];
    const current = live[i];

    if (
      isPlainDataObject(next) &&
      current &&
      typeof current === "object" &&
      !Array.isArray(current) &&
      liveHasComputed(current, memo)
    ) {
      applyDataToTarget(next, current, false, memo);
      continue;
    }

    if (
      Array.isArray(next) &&
      Array.isArray(current) &&
      liveHasComputed(current, memo)
    ) {
      mergeArray(next, current, memo);
      continue;
    }

    live[i] = clonePersistedValue(next);
  }

  for (let i = shared; i < nextLen; i++) {
    live[i] = clonePersistedValue(incoming[i]);
  }

  if (live.length > nextLen) live.length = nextLen;
}

function applyDataToTarget(
  data: Record<string, any>,
  target: Record<string, any>,
  isRoot: boolean,
  memo: WeakMap<object, boolean>
): void {
  if (!data || typeof data !== "object") return;

  for (const key in data) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
    if (isRoot && key === "version") continue;
    if (key === LEGACY_META_KEY || isUnsafePersistKey(key)) continue;
    if (isComputedKey(target, key)) continue;

    try {
      const incoming = data[key];
      const live = target[key];

      if (
        isPlainDataObject(incoming) &&
        live &&
        typeof live === "object" &&
        !Array.isArray(live) &&
        liveHasComputed(live, memo)
      ) {
        applyDataToTarget(incoming, live, false, memo);
        continue;
      }

      if (
        Array.isArray(incoming) &&
        Array.isArray(live) &&
        liveHasComputed(live, memo)
      ) {
        mergeArray(incoming, live, memo);
        continue;
      }

      target[key] = clonePersistedValue(incoming);
    } catch (err) {
      debug.warn("persist", `Error assigning property ${key}:`, err);
    }
  }
}

function applyPlainDataToStore<T>(
  data: VersionedState<T>,
  store: Store<any>
): void {
  for (const key in data) {
    if (
      key !== "version" &&
      key !== LEGACY_META_KEY &&
      !isUnsafePersistKey(key) &&
      Object.prototype.hasOwnProperty.call(data, key)
    ) {
      assignPersistedValue(store, key, (data as Record<string, any>)[key], true);
    }
  }
}

/**
 * Apply loaded data to a single store, skipping the version property
 */
function applyDataToSingleStore<T>(
  data: VersionedState<T>,
  store: Store<any>
): void {
  if (!data || typeof data !== "object") {
    return;
  }

  if (!storeHasComputed(store)) {
    applyPlainDataToStore(data, store);
    return;
  }

  applyDataToTarget(
    data as Record<string, any>,
    store as Record<string, any>,
    true,
    new WeakMap()
  );
}

/**
 * Apply data to multiple stores, matching properties to the appropriate store
 */
function applyDataToMultipleStores<T>(
  data: VersionedState<T>,
  stores: Store<any>[]
): void {
  if (!data || typeof data !== "object") {
    return;
  }

  const anyComputed = stores.some((store) => storeHasComputed(store));
  const memo = new WeakMap<object, boolean>(); // memo: cached subtree computed flags

  // Track which properties have been applied to avoid duplicates
  const appliedProps = new Set<string>();

  for (const store of stores) {
    for (const key in data) {
      if (
        key !== "version" &&
        key !== LEGACY_META_KEY &&
        !isUnsafePersistKey(key) &&
        Object.prototype.hasOwnProperty.call(data, key) &&
        key in store &&
        !appliedProps.has(key)
      ) {
        if (anyComputed && isComputedKey(store, key)) {
          appliedProps.add(key);
          continue;
        }

        try {
          const incoming = (data as Record<string, any>)[key];
          const live = (store as Record<string, any>)[key];

          if (
            anyComputed &&
            isPlainDataObject(incoming) &&
            live &&
            typeof live === "object" &&
            !Array.isArray(live) &&
            liveHasComputed(live, memo)
          ) {
            applyDataToTarget(incoming, live, false, memo);
          } else if (
            anyComputed &&
            Array.isArray(incoming) &&
            Array.isArray(live) &&
            liveHasComputed(live, memo)
          ) {
            mergeArray(incoming, live, memo);
          } else {
            assignPersistedValue(
              store as Record<string, any>,
              key,
              incoming,
              true
            );
          }
          appliedProps.add(key);
        } catch (err) {
          debug.warn("persist", `Error assigning property ${key}:`, err);
        }
      }
    }
  }
}

/**
 * Apply loaded data to stores
 */
export function applyLoadedData<T>(
  data: VersionedState<T>,
  stores: Store<any>[]
): void {
  if (!data || typeof data !== "object") {
    return;
  }

  // For a single store
  if (stores.length === 1) {
    applyDataToSingleStore(data, stores[0]);
    return;
  }

  // For multiple stores
  applyDataToMultipleStores(data, stores);
}

/**
 * Set up subscriptions to all stores
 */
export function setupSubscriptions<T>(
  stores: Store<any>[],
  save: (state: VersionedState<T>) => void
): (() => void)[] {
  const unsubscribes = stores.map((store) => {
    return onUpdate(store, () => {
      const combinedState = getCombinedState(stores);
      save(combinedState as VersionedState<T>);
    });
  });

  return unsubscribes;
}

/** Deep equality of two snapshots. Parts that did not change are the same object. */
export function same(a: any, b: any): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && same(a[key], b[key]))
  );
}

const raw = (value: any): any => value?.__raw ?? value; // __raw: raw nested value

/** The stores' own values, not copies. */
const liveState = (stores: Store<any>[]) => Object.assign({}, ...stores);

/** Every list in the stores, to tell later whether it is still the same one. */
export function findLists(stores: Store<any>[]): WeakSet<object> {
  const seen = new WeakSet<object>();
  const visit = (value: any) => {
    value = raw(value);
    if (seen.has(value) || !(Array.isArray(value) || isPlainDataObject(value)))
      return;
    seen.add(value);
    Object.values(value).forEach(visit);
  };
  visit(liveState(stores));
  return seen;
}

/** State when an async load began, and what it was compared with at the end. */
export interface Early {
  before: any;
  now: any;
  lists: WeakSet<object>;
}

/**
 * The stored value with the app's writes since `before` put back on top. An
 * object is merged key by key, items added to the end of a list go after the
 * stored ones, and for anything else the app's value wins. The app gets its own
 * values back, not copies: they can be class instances, or have a reference.
 */
export function keepWrites(
  { before, now, lists }: Early,
  stored: any,
  stores: Store<any>[]
): any {
  const merge = (before: any, now: any, stored: any, live: any): any => {
    if (same(before, now)) return stored;
    live = raw(live);
    // Items added to a list go after the stored ones. After any other change
    // the lists can't be matched up, so the stored items stay.
    if ([before, now, stored].every(Array.isArray))
      return lists.has(live) && same(before, now.slice(0, before.length))
        ? stored.concat(live.slice(before.length))
        : stored;
    if (![before, stored, live].every(isPlainDataObject)) return live;
    const out = { ...stored };
    for (const key of Object.keys({ ...before, ...now }))
      if (!(key in now)) delete out[key];
      else if (key in stored || !same(before[key], now[key]))
        out[key] = merge(before[key], now[key], stored[key], live[key]);
    return out;
  };
  return merge(before, now, stored, liveState(stores));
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
          `Property "${key}" exists in multiple stores and may be overwritten`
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
  stores: Store<any>[]
): ((state: VersionedState<T>) => void) & { flush: () => void } {
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingState: VersionedState<T> | null = null;
  const debounceMs = options.debounceMs ?? options.throttleMs ?? 100;
  const serialize = options.serialize ?? JSON.stringify;

  const flush = (): void => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    if (pendingState === null) return;

    const stateToSave = pendingState;
    pendingState = null;

    saveStateToStorage(storage, key, stateToSave, serialize, handleError);
  };

  const schedule = (state: VersionedState<T>): void => {
    // For single store, use it for security filtering
    if (stores.length === 1) {
      state = applySecurityFiltering(state, options, stores[0]);
    } else {
      // For multiple stores, we need more complex handling
      // Security filtering needs to know which store owns each property

      // First, get the original property assignments
      const storePropertyMap = new Map<string, Store<any>>();
      for (const store of stores) {
        const storeState = json(store);
        for (const key in storeState) {
          if (
            Object.prototype.hasOwnProperty.call(storeState, key) &&
            key !== "version"
          ) {
            storePropertyMap.set(key, store);
          }
        }
      }

      // Now do property-by-property filtering
      const filteredState: Record<string, any> = {};

      // Always preserve version information
      if (state.version !== undefined) {
        filteredState.version = state.version;
      }

      // Check each top-level property
      for (const key in state) {
        if (key === "version") continue; // Already handled

        const ownerStore = storePropertyMap.get(key);
        if (shouldPersistProperty(key, state[key], [], options, ownerStore)) {
          // If it's an object, recursively filter its properties
          if (
            typeof state[key] === "object" &&
            state[key] !== null &&
            !Array.isArray(state[key])
          ) {
            filteredState[key] = filterNestedObject(
              state[key],
              [key],
              options,
              ownerStore
            );
          } else {
            filteredState[key] = state[key];
          }
        }
      }

      state = filteredState as VersionedState<T>;
    }

    // Apply partial selector if provided
    if (options.partial) {
      state = options.partial(state) as VersionedState<T>;
    }

    // Add version if specified
    if (options.version !== undefined) {
      state.version = options.version;
    }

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
  storage: PersistStorage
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
