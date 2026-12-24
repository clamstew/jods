/**
 * Hidden brands / slots on the store subscription context.
 * Symbols keep long property names out of the `{ store }` gzip budget and let
 * tree-shakeable json() read generation + nested dirty keys without a WeakMap.
 *
 * `Symbol.for` keys are shared across ESM and CJS builds so mixed loads
 * (`import { store } from "jods"` + `require("jods/batch")`) see the same
 * store-context brand. Short keys keep the `{ store }` gzip budget small.
 */
export const STORE_CTX = /*#__PURE__*/ Symbol.for("jods.sc"); // sc: storeCtx
/** On a store and on each part of it that is read: the context of that store. */
export const STORE_OWN = /*#__PURE__*/ Symbol.for("jods.so"); // so: storeOwn
/** Notify-wave generation (dedupe + json cache epoch). */
export const STORE_GEN = /*#__PURE__*/ Symbol.for("jods.sg"); // sg: storeGen
/** Shared (current, previous) snapshot for one notify wave. */
export const STORE_SNAP = /*#__PURE__*/ Symbol.for("jods.ss"); // ss: storeSnap
/** Root key of last nested in-place write since json(), or `true` when more
 * than one distinct root was dirtied (rebuild all object roots). */
export const STORE_NESTED = /*#__PURE__*/ Symbol.for("jods.sn"); // sn: storeNested
/** suppressNotifications */
export const STORE_QUIET = /*#__PURE__*/ Symbol.for("jods.sq"); // sq: storeQuiet
/** originalSuppressNotifications (nested batch restore) */
export const STORE_QUIET0 = /*#__PURE__*/ Symbol.for("jods.sq0"); // sq0: storeQuiet0

/** Bump notify generation (json cache epoch + subscriber self-dedupe). */
export function bumpStoreGen(ctx: { [STORE_GEN]?: number }): void {
  ctx[STORE_GEN] = (ctx[STORE_GEN] ?? 0) + 1;
}
