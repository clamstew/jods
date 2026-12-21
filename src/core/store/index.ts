import { createStore } from "./core";
import { Store, StoreState, StoreContextOptions, StoreData } from "./types";

export {
  createSignal,
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./signal";

/**
 * Creates a reactive store with fine-grained updates via signals.
 *
 * **Computed values:** keys initialized with `computed()` infer as required
 * readonly properties of the computed return type:
 *
 * ```ts
 * const s = store({
 *   count: 0,
 *   doubled: computed(function (this: { count: number }) {
 *     return this.count * 2;
 *   }),
 * });
 * const n: number = s.doubled;
 * ```
 *
 * `ComputedValue<R>` is assignable to `R`, so you can also type properties as
 * their result type and assign `computed()` later with no cast:
 *
 * ```ts
 * interface State { count: number; doubled?: number }
 * const s = store<State>({ count: 1 });
 * s.doubled = computed(() => s.count * 2); // OK, no `as any`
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
): StoreData<T> & Store<StoreData<T>>;
export function store<T extends StoreState>(
  initialState: T
): StoreData<T> & Store<StoreData<T>> {
  return createStore(initialState) as StoreData<T> & Store<StoreData<T>>;
}

// Export types
export type { Store, StoreState, StoreContextOptions, StoreData } from "./types";
