/**
 * Time-travel history for jods stores.
 *
 * Import from `jods/history` so apps that never use history pay 0 bytes
 * on the main `jods` entry (same pattern as `jods/stream`).
 *
 * Loading this entry also installs the computed-definition registry hook so
 * history can restore `computed()` properties during time travel.
 *
 * @example
 * ```ts
 * import { store } from "jods";
 * import { history } from "jods/history";
 *
 * const counter = store({ count: 0 });
 * const counterHistory = history(counter);
 * counter.count++;
 * counterHistory.back();
 * ```
 *
 * @packageDocumentation
 */

import { Store, StoreState } from "../core/store";
import type { StoreData } from "../core/store/types";
import { History } from "./core";
import { HistoryOptions, HistoryEntry, IHistory } from "./types";
import { ensureComputedRegistryInstalled } from "./computed-registry";

// Install eagerly when the history entry is imported (before user code that
// assigns computed properties), so definitions are recorded for time-travel.
ensureComputedRegistryInstalled();

/**
 * Creates a history tracker for a store
 * @param store The store to track
 * @param options Configuration options
 * @returns A History instance
 */
export function history<T extends StoreState>(
  store: (T & Store<T>) | (StoreData<T> & Store<T>),
  options?: HistoryOptions
): History<T> {
  // Install registry hook before tracking so later computed assignments are recorded.
  ensureComputedRegistryInstalled();
  return new History<T>(store as T & Store<T>, options);
}

export type { HistoryOptions, HistoryEntry, IHistory };
export { History };
