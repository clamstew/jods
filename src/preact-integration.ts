/**
 * Preact framework integration for Jods
 *
 * Provides hooks for using Jods stores in Preact applications
 * @packageDocumentation
 */

// Re-export core functionality
export { store } from "./core";
export { computed, isComputed } from "./computed";
export { json } from "./json";
export { onUpdate } from "./life-cycle/on-update";
export type {
  Subscriber,
  Unsubscribe,
  ComputedValue,
  UnwrapComputedValue,
} from "./types";
export type { Store, StoreState, StoreData } from "./core";

// Preact-specific hooks
/**
 * Preact hook to subscribe to a Jods store
 *
 * Provides state from the store with basic properties and computed values
 *
 * @template T - Type of the store state
 * @param store - Jods store to subscribe to
 * @returns Tracked store view; read properties and computed values directly (`state.fullName`).
 */
export { useJods } from "./frameworks/preact/useJodsPreact";
