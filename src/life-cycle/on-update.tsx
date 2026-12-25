import { Store, StoreState } from "../core/store";

/**
 * Runs `callback` now, and again when something it read in `store` changed.
 * With `state => ...` it runs after every change. Returns a function that stops it.
 */
export function onUpdate<T extends StoreState>(
  store: Store<T>,
  callback: (state: T, prevState?: T) => void
): () => void;
export function onUpdate<T extends StoreState>(
  store: T & Partial<Store<T>>,
  callback: (state: T, prevState?: T) => void
): () => void;
export function onUpdate<T extends StoreState>(
  store: T & Partial<Store<T>>,
  callback: (state: T, prevState?: T) => void
): () => void {
  // If it's a jods store with a subscribe method, use it
  if (typeof store.subscribe === "function") {
    return store.subscribe(callback, { skipInitialCall: false });
  }

  // For non-jods objects, at least call once with the initial state
  try {
    callback(store as T);
  } catch (err) {
    console.error("Error in onUpdate callback:", err);
  }

  // We can't add reliable reactivity to plain objects
  // So we return a no-op cleanup function
  return () => {};
}
