/**
 * Lightweight computed-value helpers used by the store runtime.
 *
 * Kept separate from `computed()` so a minimal `{ store }` import can tree-shake
 * the computed factory while still recognizing computed values at runtime.
 */

/** Marks a computed value. */
export const COMPUTED_SYMBOL = /*#__PURE__*/ Symbol.for("jods.cv"); // cv: computed

/** @internal */
declare const ComputedBrand: unique symbol;

/** What `computed()` returns. It passes for a `T`, so a key typed `total?: number` can hold one. */
export type ComputedValue<T = any, S = any> = T & {
  (inst?: S): T;
  /** @internal */
  [COMPUTED_SYMBOL]?: true;
  /** @internal */
  markDirty?: () => void;
  /** @internal */
  __debugName?: string;
  /** @internal */
  readonly [ComputedBrand]?: true;
  /** @internal */
  [key: symbol]: unknown;
};

/** True for what `computed()` returned. In a store you read its result instead. */
export function isComputed(value: any): value is ComputedValue<any, any> {
  return typeof value === "function" && value[COMPUTED_SYMBOL] === true;
}
