/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Time-travel history for jods stores.
 *
 * Import from `jods/history` so apps that never use history pay 0 bytes
 * on the main `jods` entry (same pattern as `jods/stream`).
 *
 * @example
 * ```ts
 * import { store } from "jods";
 * import { history } from "jods/history";
 *
 * const counter = store({ count: 0 });
 * const counterHistory = history(counter);
 * counter.count++;
 * counterHistory.undo();
 * ```
 *
 * @packageDocumentation
 */

import { Store, StoreState } from "../core/store";
import { History } from "./core";
import { HistoryOptions, HistoryEntry, IHistory } from "./types";

/**
 * Creates a history tracker for a store. One step for each write, or for each `batch()`:
 *
 * ```ts
 * batch(notes, () => { notes.title = ""; notes.list = []; });
 * notesHistory.undo(); // both are back
 * ```
 *
 * @param store The store to track
 * @param options Configuration options
 * @returns A History instance
 */
export function history<T extends StoreState>(
  store: T & Store<T>,
  options?: HistoryOptions
): History<T> {
  return new History<T>(store as T & Store<T>, options);
}

export type { HistoryOptions, HistoryEntry, IHistory };
export { History };
