import { createStore } from "./engine";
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

// Without a name, hover and errors print the parts of StoreData: "{} & {} & { n: number }".
// Not exported, so the declarations that a library writes stay as they were.
/** A name for messages, not to import. Write `typeof notes`, or `StoreData<T> & Store<StoreData<T>>`. */
type JodsStore<T extends StoreState> = StoreData<T> & Store<StoreData<T>>;
