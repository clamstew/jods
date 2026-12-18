/**
 * Fine-grained read tracking for React `useJods`.
 *
 * Design notes:
 * - Property gets always resolve against a live `store.getState()` snapshot so
 *   event handlers / form submits see current values even when React did not
 *   re-render (notification skipped as unrelated to tracked paths).
 * - Nested plain objects are exposed as getter-based views (not Proxies) so
 *   `structuredClone` works and identity stays stable across renders (WeakMap
 *   cache keyed by the underlying raw object) — matching main's raw nested
 *   objects more closely than a per-render Proxy.
 * - Nested arrays remain Proxies so `.map` / index reads keep fine-grained
 *   tracking (structuredClone of those array proxies may still fail).
 * - Date / Map / Set / RegExp leafs store a content fingerprint so in-place
 *   mutations are detected when any store notification arrives.
 * - Views close over a per-hook `trackerRef` so reads from a held nested view
 *   during a later render record into that render's track tree.
 */

import { isComputed } from "../../core/computed-value";

export type PropKey = string | symbol;

export interface TrackEntry {
  /** Resolved value observed during the last tracking pass */
  value: unknown;
  /** Content fingerprint for mutable opaque leaves (Date/Map/Set/RegExp) */
  fingerprint?: unknown;
  /** Nested accesses under this property, if any */
  child?: TrackNode;
}

export interface TrackNode {
  gets: Map<PropKey, TrackEntry>;
  has?: Map<PropKey, boolean>;
  /** When set, `ownKeys` / `Object.keys` / spread was used */
  ownKeys?: PropKey[];
}

export interface TrackerState {
  root: TrackNode;
  markRead: () => void;
  store: object;
}

export type TrackerRef = { current: TrackerState };

export type ViewCache = WeakMap<
  object,
  { view: object; pathKey: string }
>;

export function createTrackNode(): TrackNode {
  return { gets: new Map() };
}

/** Clear in place so the same node can accumulate render + effect reads. */
export function clearTrackNode(node: TrackNode): void {
  node.gets.clear();
  if (node.has) node.has.clear();
  delete node.ownKeys;
}

/** Plain objects and arrays are transparent; everything else is an opaque leaf. */
export function isTrackableObject(value: unknown): value is object {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return true;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function resolveValue(value: unknown, store: object): unknown {
  if (isComputed(value)) {
    return (value as (this: object) => unknown).call(store);
  }
  return value;
}

/** Fingerprint mutable opaque leaves so in-place edits are visible. */
export function fingerprintOpaque(value: unknown): unknown {
  if (value instanceof Date) return value.getTime();
  if (value instanceof Map) return JSON.stringify([...value.entries()]);
  if (value instanceof Set) return JSON.stringify([...value.values()]);
  if (value instanceof RegExp) return `${value.source}/${value.flags}`;
  return undefined;
}

function sameOwnKeys(a: PropKey[], b: PropKey[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function pathKeyOf(path: PropKey[]): string {
  return path.map(String).join("\0");
}

export function readLivePath(store: object, path: PropKey[]): unknown {
  let current: unknown = (store as { getState: () => unknown }).getState();
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = resolveValue(Reflect.get(current as object, key), store);
  }
  return current;
}

function ensureChild(
  node: TrackNode,
  prop: PropKey,
  value: unknown
): TrackEntry {
  let entry = node.gets.get(prop);
  if (!entry) {
    entry = {
      value,
      fingerprint: fingerprintOpaque(value),
    };
    node.gets.set(prop, entry);
  } else {
    entry.value = value;
    entry.fingerprint = fingerprintOpaque(value);
  }
  return entry;
}

/**
 * Record a get at `path + [prop]` under the hook's current track root.
 * Builds intermediate child nodes as needed (held-view / late reads).
 */
export function recordGetAtPath(
  trackerRef: TrackerRef,
  path: PropKey[],
  prop: PropKey,
  value: unknown
): TrackEntry {
  const { root, markRead } = trackerRef.current;
  markRead();

  let node = root;
  for (const segment of path) {
    let parentEntry = node.gets.get(segment);
    if (!parentEntry) {
      parentEntry = { value: undefined, child: createTrackNode() };
      node.gets.set(segment, parentEntry);
    }
    if (!parentEntry.child) parentEntry.child = createTrackNode();
    node = parentEntry.child;
  }

  return ensureChild(node, prop, value);
}

function recordHasAtPath(
  trackerRef: TrackerRef,
  path: PropKey[],
  prop: PropKey,
  result: boolean
): void {
  const { root, markRead } = trackerRef.current;
  markRead();

  let node = root;
  for (const segment of path) {
    let parentEntry = node.gets.get(segment);
    if (!parentEntry) {
      parentEntry = { value: undefined, child: createTrackNode() };
      node.gets.set(segment, parentEntry);
    }
    if (!parentEntry.child) parentEntry.child = createTrackNode();
    node = parentEntry.child;
  }

  if (!node.has) node.has = new Map();
  node.has.set(prop, result);
}

function recordOwnKeysAtPath(
  trackerRef: TrackerRef,
  path: PropKey[],
  keys: PropKey[]
): void {
  const { root, markRead } = trackerRef.current;
  markRead();

  let node = root;
  for (const segment of path) {
    let parentEntry = node.gets.get(segment);
    if (!parentEntry) {
      parentEntry = { value: undefined, child: createTrackNode() };
      node.gets.set(segment, parentEntry);
    }
    if (!parentEntry.child) parentEntry.child = createTrackNode();
    node = parentEntry.child;
  }

  node.ownKeys = keys;
}

function wrapTrackable(
  value: object,
  store: object,
  path: PropKey[],
  trackerRef: TrackerRef,
  viewCache: ViewCache
): object {
  if (Array.isArray(value)) {
    return createArrayTrackingProxy(
      value,
      store,
      path,
      trackerRef,
      viewCache
    );
  }
  return getOrCreateObjectView(value, store, path, trackerRef, viewCache);
}

/**
 * Plain-object nested view with live getters. Not a Proxy — structuredClone
 * and stable WeakMap identity work like main's raw nested objects.
 */
export function getOrCreateObjectView(
  raw: object,
  store: object,
  path: PropKey[],
  trackerRef: TrackerRef,
  viewCache: ViewCache
): object {
  const pathKey = pathKeyOf(path);
  const cached = viewCache.get(raw);
  if (cached && cached.pathKey === pathKey) {
    return cached.view;
  }

  const view: Record<string | symbol, unknown> = {};
  for (const key of Reflect.ownKeys(raw)) {
    Object.defineProperty(view, key, {
      enumerable: true,
      configurable: true,
      get() {
        const liveParent = readLivePath(store, path);
        const liveRaw =
          liveParent !== null && typeof liveParent === "object"
            ? Reflect.get(liveParent as object, key)
            : undefined;
        const liveValue = resolveValue(liveRaw, store);
        recordGetAtPath(trackerRef, path, key, liveValue);
        if (isTrackableObject(liveValue)) {
          return wrapTrackable(
            liveValue,
            store,
            [...path, key],
            trackerRef,
            viewCache
          );
        }
        return liveValue;
      },
    });
  }

  viewCache.set(raw, { view, pathKey });
  return view;
}

export function createArrayTrackingProxy(
  _raw: unknown[],
  store: object,
  path: PropKey[],
  trackerRef: TrackerRef,
  viewCache: ViewCache
): unknown[] {
  // Target is unused for reads — always go live — but Proxy needs an object.
  const target: unknown[] = [];
  return new Proxy(target, {
    get(_obj, prop) {
      const live = readLivePath(store, path);
      const arr = Array.isArray(live) ? live : [];

      if (prop === Symbol.iterator) {
        recordGetAtPath(trackerRef, path, "length", arr.length);
        return function* () {
          for (let i = 0; i < arr.length; i++) {
            const item = resolveValue(arr[i], store);
            recordGetAtPath(trackerRef, path, String(i), item);
            if (isTrackableObject(item)) {
              yield wrapTrackable(
                item,
                store,
                [...path, String(i)],
                trackerRef,
                viewCache
              );
            } else {
              yield item;
            }
          }
        };
      }

      if (prop === "length") {
        recordGetAtPath(trackerRef, path, "length", arr.length);
        return arr.length;
      }

      // Array methods that read elements (map/filter/…) — bind against a
      // live projected array whose index gets go through this proxy.
      if (
        typeof prop === "string" &&
        prop in Array.prototype &&
        typeof (Array.prototype as any)[prop] === "function"
      ) {
        const projected = new Proxy(arr, {
          get(a, p, receiver) {
            if (p === "length") {
              recordGetAtPath(trackerRef, path, "length", a.length);
              return a.length;
            }
            if (typeof p === "string" && /^\d+$/.test(p)) {
              const item = resolveValue(Reflect.get(a, p), store);
              recordGetAtPath(trackerRef, path, p, item);
              if (isTrackableObject(item)) {
                return wrapTrackable(
                  item,
                  store,
                  [...path, p],
                  trackerRef,
                  viewCache
                );
              }
              return item;
            }
            const v = Reflect.get(a, p, receiver);
            return typeof v === "function" ? v.bind(a) : v;
          },
        });
        return (Array.prototype as any)[prop].bind(projected);
      }

      const liveRaw = Reflect.get(arr, prop);
      const value = resolveValue(liveRaw, store);
      recordGetAtPath(trackerRef, path, prop, value);
      if (isTrackableObject(value)) {
        return wrapTrackable(
          value,
          store,
          [...path, prop],
          trackerRef,
          viewCache
        );
      }
      return value;
    },
    has(_obj, prop) {
      const live = readLivePath(store, path);
      const arr = Array.isArray(live) ? live : [];
      const result = Reflect.has(arr, prop);
      recordHasAtPath(trackerRef, path, prop, result);
      return result;
    },
    ownKeys() {
      const live = readLivePath(store, path);
      const arr = Array.isArray(live) ? live : [];
      const keys = Reflect.ownKeys(arr);
      recordOwnKeysAtPath(trackerRef, path, keys);
      return keys;
    },
    getOwnPropertyDescriptor(_obj, prop) {
      const live = readLivePath(store, path);
      const arr = Array.isArray(live) ? live : [];
      return Reflect.getOwnPropertyDescriptor(arr, prop);
    },
  }) as unknown[];
}

/**
 * Rewrite cached leaf / ownKeys / has values in `node` from `current`.
 */
export function refreshTrackedValues(
  current: unknown,
  node: TrackNode,
  store: object
): void {
  if (node.ownKeys) {
    node.ownKeys =
      current !== null && typeof current === "object"
        ? Reflect.ownKeys(current)
        : [];
  }

  if (node.has) {
    for (const prop of node.has.keys()) {
      node.has.set(
        prop,
        current !== null && typeof current === "object"
          ? Reflect.has(current, prop)
          : false
      );
    }
  }

  for (const [prop, entry] of node.gets) {
    const raw =
      current !== null && typeof current === "object"
        ? Reflect.get(current as object, prop)
        : undefined;
    const value = resolveValue(raw, store);
    entry.value = value;
    entry.fingerprint = fingerprintOpaque(value);
    if (entry.child && isTrackableObject(value)) {
      refreshTrackedValues(value, entry.child, store);
    }
  }
}

/**
 * Returns true when any tracked access differs from `current`.
 */
export function hasTrackedChange(
  current: unknown,
  node: TrackNode,
  store: object
): boolean {
  if (node.ownKeys) {
    const keys =
      current !== null && typeof current === "object"
        ? Reflect.ownKeys(current)
        : [];
    if (!sameOwnKeys(node.ownKeys, keys)) return true;
  }

  if (node.has) {
    for (const [prop, expected] of node.has) {
      const actual =
        current !== null && typeof current === "object"
          ? Reflect.has(current, prop)
          : false;
      if (actual !== expected) return true;
    }
  }

  for (const [prop, entry] of node.gets) {
    const raw =
      current !== null && typeof current === "object"
        ? Reflect.get(current as object, prop)
        : undefined;
    const value = resolveValue(raw, store);

    if (entry.child) {
      if (!isTrackableObject(value)) {
        return true;
      }
      if (hasTrackedChange(value, entry.child, store)) {
        return true;
      }
    } else {
      if (!Object.is(entry.value, value)) return true;
      if (entry.fingerprint !== undefined) {
        if (!Object.is(entry.fingerprint, fingerprintOpaque(value))) {
          return true;
        }
      }
    }
  }

  return false;
}

export function shallowResolvedEqual(
  a: unknown,
  b: unknown,
  store: object
): boolean {
  if (Object.is(a, b)) return true;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  ) {
    return false;
  }

  const keysA = Reflect.ownKeys(a);
  const keysB = Reflect.ownKeys(b);
  if (!sameOwnKeys(keysA, keysB)) return false;

  for (const key of keysA) {
    const va = resolveValue(Reflect.get(a, key), store);
    const vb = resolveValue(Reflect.get(b, key), store);
    if (!Object.is(va, vb)) return false;
    const fa = fingerprintOpaque(va);
    if (fa !== undefined && !Object.is(fa, fingerprintOpaque(vb))) {
      return false;
    }
  }
  return true;
}

/**
 * Root tracking proxy. Reads always come from the live store; `target` is
 * only a Proxy placeholder (may be the uSES snapshot).
 */
export function createTrackingProxy<T extends object>(
  _target: T,
  store: object,
  trackerRef: TrackerRef,
  viewCache: ViewCache
): T {
  const path: PropKey[] = [];

  return new Proxy({} as T, {
    get(_obj, prop) {
      const liveRoot = (store as { getState: () => object }).getState();
      const raw = Reflect.get(liveRoot, prop);
      const value = resolveValue(raw, store);
      recordGetAtPath(trackerRef, path, prop, value);

      if (isTrackableObject(value)) {
        return wrapTrackable(
          value,
          store,
          [prop],
          trackerRef,
          viewCache
        );
      }
      return value;
    },

    has(_obj, prop) {
      const liveRoot = (store as { getState: () => object }).getState();
      const result = Reflect.has(liveRoot, prop);
      recordHasAtPath(trackerRef, path, prop, result);
      return result;
    },

    ownKeys() {
      const liveRoot = (store as { getState: () => object }).getState();
      const keys = Reflect.ownKeys(liveRoot);
      recordOwnKeysAtPath(trackerRef, path, keys);
      return keys;
    },

    getOwnPropertyDescriptor(_obj, prop) {
      const liveRoot = (store as { getState: () => object }).getState();
      const desc = Reflect.getOwnPropertyDescriptor(liveRoot, prop);
      if (desc) {
        // Keep configurable so the proxy remains compatible with React / libs.
        return { ...desc, configurable: true };
      }
      return desc;
    },
  });
}
