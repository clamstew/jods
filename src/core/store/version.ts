/**
 * Per-object version counters for structural-sharing snapshots.
 *
 * Write paths bump versions so `json()` can reuse unchanged subtree snapshots.
 * Kept tiny and dependency-free so `{ store }` import cost stays minimal.
 */

const versions = new WeakMap<object, number>();

/** Real jods store proxies created by `createStore` (not lookalikes with getState). */
const jodsStores = new WeakSet<object>();

/** Register a store proxy so `json()` can safely enable snapshot caching. */
export function registerJodsStore(store: object): void {
  jodsStores.add(store);
}

/** True only for stores created by jods `store()` / `createStore()`. */
export function isJodsStore(value: unknown): value is object {
  return !!value && typeof value === "object" && jodsStores.has(value);
}

/** Bump the version for `obj` (and optionally an ancestor chain via `parentBump`). */
export function bumpVersion(obj: object): void {
  versions.set(obj, (versions.get(obj) ?? 0) + 1);
}

/** Current version for `obj` (0 if never written). */
export function getVersion(obj: object): number {
  return versions.get(obj) ?? 0;
}
