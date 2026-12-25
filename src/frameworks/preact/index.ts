/**
 * Preact framework integration for Jods
 *
 * Provides hooks for using Jods stores in Preact applications
 * @packageDocumentation
 */

// Import from core libraries
import { StoreState, Store, StoreData } from "../../core/store";
import type { PersistOptions, PersistStorage } from "../../persist/types";

// Re-export from frameworks/preact with additional JSDoc comments
/**
 * Preact hook to subscribe to a Jods store
 *
 * Provides state from the store with basic properties and computed values
 *
 * @template T - Type of the store state
 * @param store - Jods store to subscribe to
 * @param selector - Optional slice of state; skips re-renders when unrelated keys change
 * @param isEqual - Optional equality check for the selected value (default `Object.is`)
 * @returns Current state (or selected slice) with computed properties available
 *
 * @remarks
 * Computed properties on the returned state are auto-resolved when accessed.
 * Prefer a selector when the component only needs part of the store:
 *
 * ```tsx
 * const count = useJods(counter, (s) => s.count);
 * const state = useJods(userStore);
 * const name = state.name;
 * ```
 */
export { useJods } from "./useJodsPreact";

/**
 * Preact hook for persisting Jods stores
 *
 * Handles loading and saving store data to the provided storage
 *
 * @template T - Type of the store state
 * @param storage - Storage adapter (like localStorage)
 * @param storeOrStores - Single store or array of stores to persist
 * @param options - Optional persist configuration
 * @returns Object with loading state, error state, and clear function
 *
 * @example
 * ```tsx
 * // Persist a single store
 * const { isLoading, error, clear } = usePersist(localStorage, todoStore);
 *
 * // Persist multiple stores
 * const { isLoading, error, clear } = usePersist(localStorage, [userStore, todoStore]);
 * ```
 */
export { usePersist } from "./usePersist";

// Also re-export types for convenience
export type { StoreState, Store, StoreData };
export type { PersistOptions, PersistStorage };
