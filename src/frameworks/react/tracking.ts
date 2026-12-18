/**
 * Fine-grained read tracking for React `useJods`.
 *
 * Records property accesses during render and compares cached leaf values
 * against a fresh store snapshot on notifications. Works with jods' in-place
 * nested mutations (unlike immutable-only structural-share comparators).
 */

import { isComputed } from "../../core/computed-value";

export type PropKey = string | symbol;

export interface TrackEntry {
  /** Resolved value observed during the last tracking pass */
  value: unknown;
  /** Nested accesses under this property, if any */
  child?: TrackNode;
}

export interface TrackNode {
  gets: Map<PropKey, TrackEntry>;
  has?: Map<PropKey, boolean>;
  /** When set, `ownKeys` / `Object.keys` / spread was used */
  ownKeys?: PropKey[];
}

export function createTrackNode(): TrackNode {
  return { gets: new Map() };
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

function sameOwnKeys(a: PropKey[], b: PropKey[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Rewrite cached leaf / ownKeys / has values in `node` from `current` so a
 * subsequent `hasTrackedChange` against the same snapshot returns false.
 * Required for stable `useSyncExternalStore` getSnapshot identity.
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
    if (entry.child && isTrackableObject(value)) {
      refreshTrackedValues(value, entry.child, store);
    }
  }
}

/**
 * Returns true when any tracked access differs between the cached leaf values
 * in `node` and the values reachable from `current`.
 *
 * Only walks tracked keys (untracked siblings are skipped — the main win).
 * Nested tracked paths are always walked so in-place mutations are detected
 * even when parent object identity is unchanged.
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
    } else if (!Object.is(entry.value, value)) {
      return true;
    }
  }

  return false;
}

/**
 * Shallow compare of resolved top-level own keys — used for the zero-read
 * fallback so `getSnapshot` can bail out without thrashing on fresh getState()
 * object identities.
 */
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
    if (
      !Object.is(
        resolveValue(Reflect.get(a, key), store),
        resolveValue(Reflect.get(b, key), store)
      )
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Proxy that records gets / has / ownKeys into `node` and auto-resolves
 * computed properties (same public behavior as the previous useJods proxy).
 */
export function createTrackingProxy<T extends object>(
  target: T,
  store: object,
  node: TrackNode,
  markRead: () => void
): T {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      markRead();

      // Array iterators (for...of) — track length + each yielded index.
      if (prop === Symbol.iterator && Array.isArray(obj)) {
        const lengthEntry: TrackEntry = {
          value: obj.length,
          child: undefined,
        };
        node.gets.set("length", lengthEntry);

        return function* (this: unknown) {
          for (let i = 0; i < obj.length; i++) {
            const rawItem = obj[i];
            const item = resolveValue(rawItem, store);
            let entry = node.gets.get(String(i));
            if (!entry) {
              entry = { value: item };
              node.gets.set(String(i), entry);
            } else {
              entry.value = item;
            }
            if (isTrackableObject(item)) {
              if (!entry.child) entry.child = createTrackNode();
              yield createTrackingProxy(item, store, entry.child, markRead);
            } else {
              yield item;
            }
          }
        };
      }

      const raw = Reflect.get(obj, prop, receiver);
      const value = resolveValue(raw, store);

      let entry = node.gets.get(prop);
      if (!entry) {
        entry = { value };
        node.gets.set(prop, entry);
      } else {
        entry.value = value;
      }

      if (isTrackableObject(value)) {
        if (!entry.child) entry.child = createTrackNode();
        return createTrackingProxy(value, store, entry.child, markRead);
      }

      return value;
    },

    has(obj, prop) {
      markRead();
      const result = Reflect.has(obj, prop);
      if (!node.has) node.has = new Map();
      node.has.set(prop, result);
      return result;
    },

    ownKeys(obj) {
      markRead();
      const keys = Reflect.ownKeys(obj);
      node.ownKeys = keys;
      return keys;
    },

    getOwnPropertyDescriptor(obj, prop) {
      // Object.keys / spread consult descriptors; ensure the key is visible.
      return Reflect.getOwnPropertyDescriptor(obj, prop);
    },
  });
}
