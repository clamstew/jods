/**
 * Tiny per-object version counters for structural-sharing snapshots.
 *
 * Write paths only bump a counter (optional top-level key hint). Snapshot
 * caches live in `json.ts`. `setBumpHook` lets json track dirty keys when
 * loaded; `{ store }` importers that never import json pay only this WeakMap.
 */

const versions = new WeakMap<object, number>();

/**
 * Non-enumerable bag on the store target: `{ signals, computed }`.
 * Presence also brands the proxy as a real jods store for `json()`.
 */
export const STORE_BAG = /*#__PURE__*/ Symbol();

let bumpHook: ((obj: object, key?: string) => void) | undefined;

/** @internal Called from json.ts so dirty tracking tree-shakes with json. */
export function setBumpHook(
  hook: ((obj: object, key?: string) => void) | undefined
): void {
  bumpHook = hook;
}

/** True only for stores created by jods `store()` / `createStore()`. */
export function isJodsStore(value: unknown): value is object {
  return !!value && typeof value === "object" && STORE_BAG in (value as object);
}

export function bumpVersion(obj: object, key?: string): void {
  versions.set(obj, (versions.get(obj) ?? 0) + 1);
  bumpHook?.(obj, key);
}

export function getVersion(obj: object): number {
  return versions.get(obj) ?? 0;
}
