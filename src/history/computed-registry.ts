/**
 * Registry for tracking computed property definitions across stores.
 * Used by `jods/history` for time-travel restoration of computed properties.
 *
 * Supports both direct and nested computed properties:
 * - Direct: `store.doubled = computed(...)`
 * - Nested: `store.stats.total = computed(...)` (path: "stats.total")
 *
 * The registry is installed as a hook so a minimal `{ store }` import does not
 * pay for WeakMaps / history indexing until `jods/history` is loaded.
 *
 * @module computed-registry
 */

import type { ComputedValue } from "../core/computed-value";
import { Store, StoreState } from "../core/store/types";
import { setComputedRegisterHook } from "../core/computed-hooks";

/**
 * A single computed definition entry
 */
export interface ComputedDefinition {
  /** The computed value (the callable function returned by computed()) */
  computedValue: ComputedValue<any>;
  /** The history index when this definition was set (for versioned tracking) */
  historyIndex: number;
}

/**
 * Map of property path -> array of definitions (for versioned history)
 * Path can be "key" for direct or "parent.child" for nested
 */
export type ComputedDefinitionsMap = Map<string, ComputedDefinition[]>;

/**
 * WeakMap from store to its computed definitions
 * Using WeakMap so stores can be garbage collected
 */
const storeComputedDefinitions = new WeakMap<object, ComputedDefinitionsMap>();

/**
 * WeakMap from store to its current history index
 * Updated by history module when navigating
 */
const storeHistoryIndex = new WeakMap<object, number>();

let installed = false;

/**
 * Get or create the computed definitions map for a store
 */
function getDefinitionsMap(store: object): ComputedDefinitionsMap {
  let map = storeComputedDefinitions.get(store);
  if (!map) {
    map = new Map();
    storeComputedDefinitions.set(store, map);
  }
  return map;
}

/**
 * Record a computed definition on the root store (history hook target).
 */
function recordComputedDefinition<T extends StoreState>(
  store: T & Store<T>,
  key: string,
  computedValue: ComputedValue<any>
): void {
  const map = getDefinitionsMap(store);
  const currentIndex = storeHistoryIndex.get(store) ?? 0;

  let definitions = map.get(key);
  if (!definitions) {
    definitions = [];
    map.set(key, definitions);
  }

  definitions.push({
    computedValue,
    historyIndex: currentIndex,
  });
}

/**
 * Install the registry hook used by core store traps.
 * Idempotent — safe to call from every `history()` construction.
 */
export function ensureComputedRegistryInstalled(): void {
  if (installed) return;
  installed = true;
  setComputedRegisterHook(recordComputedDefinition);
}

/**
 * Get the computed definition for a property path at a specific history index.
 * Returns the definition that was active at that point in history.
 *
 * @param store - The store instance
 * @param path - The property path (e.g., "doubled" or "stats.total")
 * @param historyIndex - The history index to look up
 * @returns The computed value, or undefined if none exists
 */
export function getComputedDefinition<T extends StoreState>(
  store: T & Store<T>,
  path: string,
  historyIndex: number
): ComputedValue<any> | undefined {
  const definitions = storeComputedDefinitions.get(store)?.get(path);
  if (!definitions) return undefined;

  // The latest one that is not newer than historyIndex, else the first one
  let best: ComputedDefinition | undefined;
  for (const def of definitions)
    if (def.historyIndex <= historyIndex && !(def.historyIndex <= (best?.historyIndex as number)))
      best = def;
  return (best || definitions[0]).computedValue;
}

/**
 * Get all computed property paths for a store
 * Includes both direct properties and nested paths
 *
 * @param store - The store instance
 * @returns Array of property paths that have computed definitions
 */
export function getComputedKeys<T extends StoreState>(
  store: T & Store<T>
): string[] {
  const map = storeComputedDefinitions.get(store);
  if (!map) return [];
  return Array.from(map.keys());
}

/**
 * Set a value at a nested path in an object
 *
 * @param obj - The root object
 * @param path - Dot-separated path (e.g., "stats.total")
 * @param value - The value to set
 */
export function setNestedValue(obj: any, path: string, value: any): void {
  const parts = path.split(".");
  let current = obj;

  // Navigate to the parent of the target property
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    current[part] ??= {};
    current = current[part];
  }

  // Set the final property
  const finalKey = parts[parts.length - 1];
  current[finalKey] = value;
}

/**
 * Update the current history index for a store.
 * Called by the history module when navigating.
 *
 * @param store - The store instance
 * @param index - The current history index
 */
export function setStoreHistoryIndex<T extends StoreState>(
  store: T & Store<T>,
  index: number
): void {
  storeHistoryIndex.set(store, index);
}

/**
 * Get the current history index for a store
 *
 * @param store - The store instance
 * @returns The current history index, or 0 if not set
 */
export function getStoreHistoryIndex<T extends StoreState>(
  store: T & Store<T>
): number {
  return storeHistoryIndex.get(store) ?? 0;
}

/**
 * Clear all computed definitions for a store.
 * Useful for cleanup or testing.
 *
 * @param store - The store instance
 */
export function clearComputedDefinitions<T extends StoreState>(
  store: T & Store<T>
): void {
  storeComputedDefinitions.delete(store);
  storeHistoryIndex.delete(store);
}
