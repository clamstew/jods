/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */

import { Store, StoreState } from "../core/store";
import { History } from "./core";
import type { HistoryOptions } from "./types";

/**
 * Undo and redo for a store. In one that is saved or shared with `jods/live`, only for what was done on this page:
 *
 * ```ts
 * const notesHistory = history(notes);
 * notes.title = "";
 * notes.list = []; // one turn of your code is one undo step
 * notesHistory.undo(); // both are back
 * ```
 *
 * What one turn of your code writes is one step. What somebody types into a field is one step until
 * they leave the field or press Enter, with all corrections and however long it takes: nothing to do
 * for that on focus or blur. A text that was deleted or replaced as a whole can be taken back on its
 * own, and in a `<textarea>` a pause of a second begins a new step. `render()` follows `canUndo` and `canRedo`.
 * `batch(fn)` from `jods/batch` runs `fn`, then `flush()`: every store.
 */
export function history<T extends StoreState>(
  store: T & Store<T>,
  options?: HistoryOptions
): History<T> {
  return new History<T>(store as T & Store<T>, options);
}

export type { HistoryOptions };
export { History };
