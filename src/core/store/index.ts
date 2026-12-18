import { createStore } from "./core";
import { Store, StoreState, StoreContextOptions } from "./types";
import type { ComputedValue } from "../computed-value";

export {
  createSignal,
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./signal";

/**
 * Initial state may mix plain values and `computed()` factories for each key.
 * Use when constructing a store whose interface uses plain result types.
 */
export type StoreInitial<T extends StoreState> = {
  [K in keyof T]: [T[K]] extends [ComputedValue<infer R, any>]
    ? T[K] | ComputedValue<R>
    : T[K] | ComputedValue<T[K]>;
};

/**
 * Creates a reactive store with fine-grained updates via signals.
 *
 * **Computed values:** `ComputedValue<R>` is assignable to `R`, so you can
 * type properties as their result type and assign `computed()` with no cast:
 *
 * ```ts
 * interface State { count: number; doubled?: number }
 * const s = store<State>({ count: 1 });
 * s.doubled = computed(() => s.count * 2); // OK — no `as any`
 * const n: number | undefined = s.doubled;
 * ```
 *
 * You may also declare `doubled?: ComputedValue<number>` when you want the
 * brand visible on the type. Prefer `json(store)` when you need a plain snapshot.
 * For initial-state computeds with a plain-typed interface, cast the argument as
 * `StoreInitial<State>` or assign computeds after construction.
 *
 * @param initialState Initial store state
 * @param options Configuration options
 * @returns Mutable proxy object with Store interface
 */
export function store<T extends StoreState>(
  initialState: T,
  options: StoreContextOptions = {}
): T & Store<T> {
  return createStore(initialState, options);
}

// Export types
export type { Store, StoreState, StoreContextOptions } from "./types";
