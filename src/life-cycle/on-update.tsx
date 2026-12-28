import { storeOf, subscribe } from "../core/store/engine";
/**
 * Runs `callback` now, and again when something it read in `store` changed.
 * One that reads nothing runs after every change. Returns a function that stops it.
 */
export function onUpdate(store: object, callback: () => void): () => void {
  return subscribe(storeOf(store)!, callback);
}
