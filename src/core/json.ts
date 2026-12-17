import { isComputed } from "./computed-value";
import { Store, StoreState } from "./store";
import {
  getVersion,
  isJodsStore as isRegisteredJodsStore,
} from "./store/version";

/** Cached root snapshot per store instance. */
const storeSnapshots = new WeakMap<
  object,
  { version: number; snapshot: unknown }
>();

/** Cached snapshot per nested source object (structural sharing). */
const nodeSnapshots = new WeakMap<
  object,
  { version: number; snapshot: unknown }
>();

/**
 * Creates a deep clone of an object with computed values resolved.
 * Unchanged nested objects reuse prior snapshot identity when their
 * version (see `bumpVersion`) has not advanced.
 */
function cloneWithSharing<T>(
  obj: T,
  visited = new WeakMap<object, any>()
): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }

  // Handle circular references
  if (visited.has(obj as object)) {
    return visited.get(obj as object);
  }

  // Reuse a prior snapshot when this subtree has not been written since
  const version = getVersion(obj as object);
  const cached = nodeSnapshots.get(obj as object);
  if (cached && cached.version === version) {
    visited.set(obj as object, cached.snapshot);
    return cached.snapshot as T;
  }

  // Create result based on object type
  const result: any = Array.isArray(obj) ? [] : {};

  // Add to visited objects map before recursing to handle circular refs
  visited.set(obj as object, result);

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const value = obj[i];
      if (isComputed(value)) {
        result[i] = value();
      } else if (typeof value === "object" && value !== null) {
        result[i] = cloneWithSharing(value, visited);
      } else {
        result[i] = value;
      }
    }
  } else {
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const value = (obj as Record<string, any>)[key];

        if (isComputed(value)) {
          result[key] = value();
        } else if (typeof value === "object" && value !== null) {
          result[key] = cloneWithSharing(value, visited);
        } else {
          result[key] = value;
        }
      }
    }
  }

  nodeSnapshots.set(obj as object, { version, snapshot: result });
  return result as T;
}

/**
 * Deep-clones without structural sharing (plain objects / one-off state).
 * Kept for the non-store overload so identity semantics stay a full copy.
 */
function deepClone<T>(obj: T, visited = new WeakMap<object, any>()): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }

  if (visited.has(obj as object)) {
    return visited.get(obj as object);
  }

  const result: any = Array.isArray(obj) ? [] : {};
  visited.set(obj as object, result);

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      result[i] = deepClone(obj[i], visited);
    }
    return result as unknown as T;
  }

  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const value = (obj as Record<string, any>)[key];

      if (isComputed(value)) {
        result[key] = value();
      } else if (typeof value === "object" && value !== null) {
        result[key] = deepClone(value, visited);
      } else {
        result[key] = value;
      }
    }
  }

  return result as T;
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
  // Registered jods store: versioned cache + structural sharing
  if (isRegisteredJodsStore(storeOrState)) {
    const storeRef = storeOrState as object;
    const version = getVersion(storeRef);
    const cached = storeSnapshots.get(storeRef);
    if (cached && cached.version === version) {
      return cached.snapshot as T;
    }

    // getState() yields raw nested objects (same identities version bumps use)
    const state = (storeOrState as Store<T>).getState();
    const cloned = cloneWithSharing(state);
    storeSnapshots.set(storeRef, { version, snapshot: cloned });
    return cloned;
  }

  // Store-like objects (e.g. tests' FakeStore): use getState() when present, but
  // do not cache — only registered jods stores participate in versioned sharing.
  // Prefer property access over `in` for jods proxies; FakeStore has getState on
  // the prototype so either check works there.
  if (
    storeOrState &&
    typeof storeOrState === "object" &&
    typeof (storeOrState as Store<T>).getState === "function"
  ) {
    return deepClone((storeOrState as Store<T>).getState());
  }

  // Plain object path: full deep clone (no cross-call identity sharing)
  return deepClone(storeOrState);
}
