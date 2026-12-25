import { createStore } from "./core";
import { Store, StoreState, StoreData } from "./types";

/**
 * State as a plain object. Change it directly, and the next line already sees it:
 *
 * ```ts
 * const notes = store({
 *   list: [] as Note[], // an empty list needs its type
 *   open: computed((): number => notes.list.filter(note => !note.done).length),
 * });
 * notes.list.push({ text: "Hi", done: false }); // no copies
 * notes.open; // 1, without () or .value
 * ```
 *
 * To add a computed value later, give its type first:
 * `store<{ n: number; double?: number }>({ n: 1 })`, then `s.double = computed(() => s.n * 2)`.
 */
export function store<T extends StoreState>(
  initialState: T
): JodsStore<T> {
  return createStore(initialState) as JodsStore<T>;
}

// Export types
export type { Store, StoreState, StoreData } from "./types";

// Only a name: without it, hover and errors print the parts of StoreData
// ("{} & {} & { n: number }"). Not exported, so declarations stay as they were.
type JodsStore<T extends StoreState> = StoreData<T> & Store<StoreData<T>>;
