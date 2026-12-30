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
 * batch(notes, () => { notes.title = ""; notes.list = []; }); // from jods/batch: one step
 * notesHistory.undo(); // both are back
 * ```
 *
 * What one turn of your code writes is one step. Text typed into one field is one step, until a
 * pause of a second or another write. `render()` follows `canUndo` and `canRedo`.
 */
export function history<T extends StoreState>(
  store: T & Store<T>,
  options?: HistoryOptions
): History<T> {
  return new History<T>(store as T & Store<T>, options);
}

export type { HistoryOptions };
export { History };
