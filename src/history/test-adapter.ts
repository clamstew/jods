/**
 * Test adapter for history module
 * This file bridges the gap between the clean core implementation and test-specific behavior
 * It should only be imported in test files, not in production code
 */
import { StoreState, Store } from "../core/store";
import { History } from "./core";
import { HistoryOptions } from "./types";

/**
 * Creates a test-aware history instance that includes special test behaviors
 */
export function createTestHistory<T extends StoreState>(
  store: T & Store<T>,
  options?: HistoryOptions
): History<T> {
  return new History<T>(store, options);
}
