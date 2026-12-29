import type { Unsubscribe } from "../types";

/**
 * Runs `callback` now, and again when something it read in `store` changed.
 * One that reads nothing runs after every change. Returns a function that stops it.
 */
export function onUpdate(store: object, callback: () => void): Unsubscribe {
  const s: any = store;
  if (typeof s.subscribe === "function") return s.subscribe(callback);
  // Not a store: it cannot say when something changes
  try {
    callback();
  } catch (err) {
    console.error(err);
  }
  return (() => {}) as Unsubscribe;
}
