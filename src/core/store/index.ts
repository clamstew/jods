import { createStore } from "./core";
import { Store, StoreState, StoreContextOptions } from "./types";

export {
  createSignal,
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./signal";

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
 * Initial state may include `computed()` values alongside plain data.
 *
 * @param initialState Initial store state
 * @param options Configuration options
 * @returns Mutable proxy object with Store interface
 */
export function store<T extends StoreState>(
  initialState: T,
  options?: StoreContextOptions
): T & Store<T>;
export function store<T extends StoreState>(
  initialState: T
): T & Store<T> {
  return createStore(initialState);
}

// Export types
export type { Store, StoreState, StoreContextOptions } from "./types";
