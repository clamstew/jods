/**
 * Hidden brands / slots on the store subscription context.
 * Symbols keep long property names out of the `{ store }` gzip budget and let
 * tree-shakeable json() read generation + nested dirty keys without a WeakMap.
 */
export const STORE_CTX = /*#__PURE__*/ Symbol();
/** Notify-wave generation (dedupe + json cache epoch). */
export const STORE_GEN = /*#__PURE__*/ Symbol();
/** Shared (current, previous) snapshot for one notify wave. */
export const STORE_SNAP = /*#__PURE__*/ Symbol();
/** Root key of last nested in-place write since json(), or true for full. */
export const STORE_NESTED = /*#__PURE__*/ Symbol();
/**
 * Soft dirty flag for json() while STORE_GEN is deferred (batch writes).
 * json() rebuilds when set; cleared after a successful snapshot build.
 */
export const STORE_DIRTY = /*#__PURE__*/ Symbol();
/** suppressNotifications */
export const STORE_QUIET = /*#__PURE__*/ Symbol();
/** originalSuppressNotifications (nested batch restore) */
export const STORE_QUIET0 = /*#__PURE__*/ Symbol();

/** Bump notify generation (json cache epoch + subscriber self-dedupe). */
export function bumpStoreGen(ctx: {
  [STORE_GEN]?: number;
  [STORE_DIRTY]?: boolean;
}): void {
  ctx[STORE_GEN] = (ctx[STORE_GEN] ?? 0) + 1;
  ctx[STORE_DIRTY] = false;
}

/** Mark json cache soft-dirty without bumping STORE_GEN (batch hot path). */
export function markStoreDirty(ctx: {
  [STORE_DIRTY]?: boolean;
}): void {
  ctx[STORE_DIRTY] = true;
}
