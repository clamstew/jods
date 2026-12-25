/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */

import { Store, StoreState } from "../core/store";
import { History } from "./core";
import { HistoryOptions, HistoryEntry, IHistory } from "./types";
import { ensureComputedRegistryInstalled } from "./computed-registry";

// Install eagerly when the history entry is imported (before user code that
// assigns computed properties), so definitions are recorded for time-travel.
ensureComputedRegistryInstalled();

/**
 * Undo and redo for a store. After `persist()`, so that loading is no step:
 *
 * ```ts
 * const notesHistory = history(notes);
 * batch(notes, () => { notes.title = ""; notes.list = []; }); // from jods/batch: one step
 * notesHistory.undo(); // both are back
 * ```
 *
 * One step for each write, or for each `batch()`. Text typed into one field is one step, until a
 * pause of a second or another write. `render()` follows `canUndo` and `canRedo`.
 */
export function history<T extends StoreState>(
  store: T & Store<T>,
  options?: HistoryOptions
): History<T> {
  return new History<T>(store as T & Store<T>, options);
}

export type { HistoryOptions, HistoryEntry, IHistory };
export { History };
