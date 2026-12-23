import { getCurrentSubscriber, setCurrentSubscriber } from "./store/subscriber-bag";

/**
 * Lightweight computed-value helpers used by the store runtime.
 *
 * Kept separate from `computed()` so a minimal `{ store }` import can tree-shake
 * the computed factory while still recognizing computed values at runtime.
 */

/**
 * Symbol for identifying computed properties
 */
export const COMPUTED_SYMBOL = /*#__PURE__*/ Symbol.for("jods.cv"); // cv: computed

/**
 * Brand symbol for computed values (compile-time identification)
 * @internal
 */
declare const ComputedBrand: unique symbol;

/**
 * Interface for computed value object.
 *
 * IMPORTANT: This type extends T so that ComputedValue<number> is assignable to number,
 * enabling excellent DX where computed properties can be used like regular values.
 */
export type ComputedValue<T = any, S = any> = T & {
  /** Call signature - computed values are callable */
  (inst?: S): T;
  /** @internal Runtime symbol for identifying computed properties */
  [COMPUTED_SYMBOL]?: true;
  /** @internal Method to mark the computed as needing recalculation */
  markDirty?: () => void;
  /** @internal Debug name for development */
  __debugName?: string;
  /** @internal Brand for type identification */
  readonly [ComputedBrand]?: true;
  /** Allow internal symbol keys (e.g. COMPUTED_IS_DIRTY on the factory) */
  [key: symbol]: unknown;
};

/**
 * Checks if a value is a computed property
 */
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
