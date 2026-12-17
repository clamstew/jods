import { Store, StoreState } from "../store";
import { History } from "./core";
import { HistoryOptions, HistoryEntry, IHistory } from "./types";
import { ensureComputedRegistryInstalled } from "../computed-registry";

/**
 * Creates a history tracker for a store
 * @param store The store to track
 * @param options Configuration options
 * @returns A History instance
 */
export function history<T extends StoreState>(
  store: T & Store<T>,
  options?: HistoryOptions
): History<T> {
  // Install registry hook before tracking so later computed assignments are recorded.
  ensureComputedRegistryInstalled();
  return new History<T>(store, options);
}

// Export types
export type { HistoryOptions, HistoryEntry, IHistory };
export { History };
