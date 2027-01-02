import { NODE, subscribe } from "../core/store/engine";
import type { Unsubscribe } from "../types";

/**
 * Runs `callback` now, and again when something it read was changed: once, after the code that changed it.
 * One that reads nothing runs after every change of `store`. Returns a function that stops it.
 */
export function onUpdate(store: object, callback: () => void): Unsubscribe {
  return subscribe((store as any)?.[NODE]?.s, callback);
}
