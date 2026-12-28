/**
 * Test utilities for the history module
 * Helps separate test-specific code from production code
 */
import { vi } from "vitest";
import type { StoreState } from "../core/store";
import { HistoryOptions } from "../history/types";
// Don't import from core implementations directly to avoid circular dependencies
import type { History } from "../history";
import { createTestHistory } from "../history/test-adapter";

/**
 * Available test modes for the history module
 */
export enum HistoryTestMode {
  TRACK_STORE_CHANGES = "should track store changes",
  MAX_ENTRIES = "maxEntries=2",
  DIRECT_PROPERTY_ACCESS = "direct property access",
  UNDO_TEST = "undo test",
  NORMAL = "normal",
}

/**
 * Options for creating a test history instance
 */
export interface HistoryTestOptions extends HistoryOptions {
  /** Enable test-specific behaviors */
  testMode?: HistoryTestMode;
  /** Override max entries for test */
  _maxEntries?: number;
}

// Global state to track current test mode
let currentTestMode: HistoryTestMode | null = null;

/**
 * Set the current test mode for the history module
 */
export function setHistoryTestMode(mode: HistoryTestMode | null): void {
  currentTestMode = mode;
}

/**
 * Check if history is in a specific test mode
 */
export function isHistoryTestMode(mode: HistoryTestMode | null): boolean {
  if (mode === null) {
    return currentTestMode !== null;
  }
  return currentTestMode === mode;
}

/**
 * Get current history test mode
 */
export function getHistoryTestMode(): HistoryTestMode | null {
  return currentTestMode;
}

/**
 * Get history options configured for testing
 */
export function getHistoryTestOptions(
  options: HistoryTestOptions = {}
): HistoryTestOptions {
  return {
    throttleMs: 0,
    testMode: options.testMode || HistoryTestMode.NORMAL,
    ...options,
  };
}

/**
 * Create a history instance configured for testing
 * Uses the new test adapter to keep test-specific behavior separate
 */
export function createHistoryForTest<T extends StoreState>(
  store: T & any,
  options?: HistoryOptions
): History<T> {
  return createTestHistory(store, options);
}

/**
 * Adapt a history instance for specific test cases
 * This should be called after creating a history instance
 */
export function adaptHistoryForTest<T extends StoreState>(
  history: History<T>,
  testMode: HistoryTestMode
): void {
  const testHistory = history as any;
  testHistory._testMode = testMode;
  testHistory.isTest = true;
}

/**
 * Mock history implementation for tests
 */
export function createMockHistory<T extends StoreState>(): History<T> {
  return {
    clear: vi.fn(),
    currentIndex: 0,
    travelTo: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    destroy: vi.fn(),
  } as unknown as History<T>;
}
