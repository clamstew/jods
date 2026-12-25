import { json } from "../json";
import { onUpdate } from "../life-cycle/on-update";
import { isComputed } from "../core/computed-value";
import { STORE_CTX } from "../core/store/store-meta";
import { getRawValue, isPlainObject } from "../core/store/traps/helpers";
import type { Store } from "../core/store";
import type {
  PersistStorage,
  PersistOptions,
  VersionedState,
  PersistOperation,
  PersistMeta,
} from "./types";
import { applySecurityFiltering } from "./security";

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

/**
 * What happens with an error when there is no `onError`: it goes to the console
 */
export function defaultErrorHandler(
  error: Error,
  operation: PersistOperation
): void {
  console.error(`[jods/persist] could not ${operation}:`, error);
}

/** Skip stringified symbols, including the old `"Symbol()"` metadata key, and prototype keys. */
function isUnsafePersistKey(key: string): boolean {
  return (
    key.startsWith("Symbol(") ||
    key == "__proto__" ||
    key == "constructor" ||
    key == "prototype"
  );
}

/** Two stores in one persist() must not share a saved top-level key. */
export function assertDistinctPersistKeys(stores: Store<any>[]): void {
  const seen: any = {}; // seen: keys already taken by an earlier store
  const done: any[] = []; // done: stores already checked, so the same store twice is fine
  if (!stores[1]) return;
  stores.forEach((store) => {
    if (done.includes(store)) return;
    done.push(store);
    const state = store.getState();
    const ck = (store as any)[STORE_CTX]?.ck; // ck: definedComputedKeys
    for (const key in state)
      if (!isUnsafePersistKey(key) && (typeof state[key] != "function" || ck?.has(key))) {
        if (key in seen) throw TypeError('persist() stores share "' + key + '"');
        seen[key] = 1;
      }
  });
}

function isComputedKey(target: any, key: string): boolean {
  const ctx = target?.[STORE_CTX]; // ctx: store subscription context
  if (ctx) return !!ctx.ck?.has?.(key); // ck: definedComputedKeys
  return isComputed(getRawValue(target)?.[key]);
}

function hasComputedInRaw(
  value: any,
  seen: WeakSet<object> = new WeakSet(),
  memo?: WeakMap<object, boolean> // memo: cached subtree computed flags
): boolean {
  if (isComputed(value)) return true;
  const raw = getRawValue(value);
  if (!raw || typeof raw !== "object" || seen.has(raw)) return false;
  let found = memo?.get(raw);
  if (found === undefined) {
    seen.add(raw);
    found = Object.values(raw).some((v) => hasComputedInRaw(v, seen, memo));
    memo?.set(raw, found);
  }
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
  return live?.[STORE_CTX] // STORE_CTX: store subscription context
    ? storeHasComputed(live)
    : hasComputedInRaw(live, undefined, memo);
}

export function clonePersistedValue(value: any): any {
  if (typeof structuredClone !== "function") return value;
  try {
    return structuredClone(value);
  } catch {
    return value;
  }
}

function omitComputedFromSnapshot(snapshot: any, raw: any): any {
  if (Array.isArray(snapshot)) {
    return snapshot.map((item, index) =>
      omitComputedFromSnapshot(item, raw?.[index])
    );
  }
  if (!isPlainObject(snapshot)) return snapshot;

  const result: Record<string, any> = {};
  const rawObj = getRawValue(raw);
  for (const key of Object.keys(snapshot)) {
    if (isUnsafePersistKey(key)) continue;
    if (isComputed(rawObj?.[key])) continue;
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

/** Run `fn` for every item, then throw the first error, if any. */
function each<T>(list: T[], fn: (item: T, i: number) => void): void {
  const errors: unknown[] = [];
  list.forEach((item, i) => {
    try {
      fn(item, i);
    } catch (err) {
      errors.push(err);
    }
  });
  if (errors.length) throw errors[0];
}

/**
 * Write `next` to `live[key]`. An object or list that holds `computed()` values
 * is updated in place, so those survive; anything else is replaced.
 * List items match by position only, so an item keeps none of its old plain keys.
 */
function assign(
  live: any,
  key: string | number,
  next: any,
  memo: WeakMap<object, boolean> | undefined,
  inList?: boolean
): void {
  const current = live[key];
  if (
    memo &&
    (Array.isArray(next)
      ? Array.isArray(current)
      : isPlainObject(next) && !Array.isArray(current)) &&
    liveHasComputed(current, memo)
  ) {
    if (Array.isArray(next)) {
      each(next, (item, i) => assign(current, i, item, memo, true));
      if (current.length > next.length) current.length = next.length;
    } else {
      if (inList) {
        const raw = getRawValue(current);
        for (const k in raw)
          if (
            !(k in next) &&
            typeof raw[k] !== "function" &&
            !hasComputedInRaw(raw[k])
          )
            delete current[k];
      }
      assignKeys(current, next, memo, undefined, inList);
    }
  } else live[key] = next;
}

function assignKeys(
  live: any,
  data: Record<string, any>,
  memo: WeakMap<object, boolean> | undefined, // memo: computed flags, or none when nothing is computed
  skip?: (key: string) => boolean,
  inList?: boolean
): void {
  each(Object.keys(data), (key) => {
    if (
      !isUnsafePersistKey(key) &&
      !skip?.(key) &&
      !(memo && isComputedKey(live, key))
    )
      assign(live, key, data[key], memo, inList);
  });
}

/**
 * Apply loaded data to stores. With several, each key goes to the first store
 * that has it. `versioned`: `version` in the data is persist's own, not the app's.
 */
export function applyLoadedData<T>(
  data: VersionedState<T>,
  stores: Store<any>[],
  versioned: boolean,
  exact?: boolean // drop keys inside an object that the data does not have
): void {
  if (!data || typeof data !== "object") return;
  const memo = stores.some(storeHasComputed)
    ? new WeakMap<object, boolean>()
    : undefined;
  // A subscriber that throws on half-loaded state must not stop the rest
  each(stores, (store) =>
    assignKeys(
      store,
      data,
      memo,
      (key) =>
        (key === "version" &&
          (versioned || !stores.some((s) => key in s))) ||
        (stores.length > 1 && stores.find((s) => key in s) !== store),
      exact
    )
  );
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

/** The stores' own values, not copies. */
const liveState = (stores: Store<any>[]) => Object.assign({}, ...stores);

/** Every list in the stores, to tell later whether it is still the same one. */
export function findLists(stores: Store<any>[]): WeakSet<object> {
  const seen = new WeakSet<object>();
  const visit = (value: any) => {
    value = getRawValue(value);
    if (seen.has(value) || !(Array.isArray(value) || isPlainObject(value)))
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
  lists?: WeakSet<object>; // without it, a new list counts as the same one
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
    live = getRawValue(live);
    if (same(before, stored)) return live;
    // Items added to a list go after the stored ones. After any other change
    // the lists can't be matched up, so the stored items stay.
    if (Array.isArray(now) && Array.isArray(stored))
      return Array.isArray(before) &&
        (!lists || lists.has(live)) &&
        same(before, now.slice(0, before.length))
        ? stored.concat(live.slice(before.length))
        : stored;
    if (![before, stored, live].every(isPlainObject)) return live;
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
  assertDistinctPersistKeys(stores);
  const states = stores.map(snapshotStoreState);
  // A single store's own snapshot: json() reuses the parts that did not change
  return states[1] ? Object.assign({}, ...states) : states[0];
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
): ((state: VersionedState<T>) => void) & { flush: () => void; look?: () => void } {
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingState: VersionedState<T> | null = null;
  const debounceMs = options.debounceMs ?? options.throttleMs ?? 100;
  const serialize =
    options.serialize ??
    ((state: VersionedState<T>) =>
      JSON.stringify(state, (key, value) =>
        key.startsWith("Symbol(") ? void 0 : value
      ));

  // Runs once per save, not once per write
  const prepare = (state: VersionedState<T>): VersionedState<T> => {
    // With several stores, each key is filtered by the rules of the store that owns it
    const lastFirst = [...stores].reverse();
    state = stores[1]
      ? Object.assign(
          {},
          ...Object.keys(state).map((key) =>
            applySecurityFiltering(
              { [key]: state[key] },
              options,
              lastFirst.find((store) => key in store)
            )
          )
        )
      : applySecurityFiltering(state, options, stores[0]);

    // Apply partial selector if provided
    if (options.partial) {
      state = options.partial(state) as VersionedState<T>;
    }

    // Add version if specified. A copy, because json() caches its snapshot.
    return options.version === undefined
      ? state
      : { ...state, version: options.version };
  };

  // The page may close before the timer fires. A phone can also end a page it
  // has hidden without `pagehide`, so save when it is hidden too. Not when it is shown
  // again: after the Back button it first looks at the storage, or it would save old values.
  const hide = () => document.hidden && flush();
  const onLeave = (call: "addEventListener" | "removeEventListener"): void => {
    globalThis[call]?.("pagehide", flush);
    globalThis[call]?.("visibilitychange", hide);
  };

  const flush = (): void => {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    onLeave("removeEventListener");
    if (!pendingState) return;

    const state = pendingState;
    pendingState = null;
    try {
      storage.setItem(key, serialize(prepare(state)));
    } catch (err) {
      handleError(err as Error, "save");
    }
  };

  const schedule = (state: VersionedState<T>): void => {
    pendingState = state;

    // A throttle keeps the first timer, so steady writes can't put off the save
    if (saveTimer && options.throttleMs === debounceMs) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, debounceMs);
    onLeave("addEventListener");
  };

  schedule.flush = flush;
  return schedule;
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
    typeof value == "object" &&
    !!value &&
    typeof (value as PersistStorage).getItem == "function" &&
    typeof (value as PersistStorage).setItem == "function"
  );
}

/**
 * Type guard to check if a store is being persisted
 */
export function isPersisted(store: unknown): boolean {
  return persistMeta.has(store as object);
}

/**
 * Get persistence metadata from a store if it exists
 * Used internally by helper functions like clearPersisted
 */
export function getPersistMeta(store: unknown): PersistMeta | undefined {
  return persistMeta.get(store as object);
}

/**
 * Export PERSIST_SYMBOL for use in core.ts or other modules if needed.
 */
export { PERSIST_SYMBOL };
