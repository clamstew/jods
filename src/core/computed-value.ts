import { getCurrentSubscriber, setCurrentSubscriber } from "./store/subscriber-bag";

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

/**
 * Force computed properties to refresh after batched writes.
 *
 * Proxy access returns evaluated values (not the computed function), so the
 * reliable refresh is to read each key and let the getter recompute when dirty.
 * Dependency signal writes already call each computed's markDirty during the batch.
 */
export function markAllComputedDirty<T extends object>(
  proxy: T,
  ck: Set<string> // ck: definedComputedKeys
): void {
  // Whoever is running now did not ask for these: no dependency.
  const sub = getCurrentSubscriber();
  setCurrentSubscriber(null);
  for (const key of ck) {
    try {
      void (proxy as any)[key];
    } catch {}
  }
  setCurrentSubscriber(sub);
}
