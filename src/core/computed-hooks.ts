import type { ComputedValue } from "./computed-value";
import type { Store, StoreState } from "./store/types";

/**
 * Optional hook so `jods/history` can record computed definitions without
 * pulling the registry into a minimal `{ store }` import.
 *
 * Core always calls {@link registerComputedDefinition}; with no hook installed
 * that is a no-op (apps that never import history pay ~0 bytes for registry).
 */
export type ComputedRegisterFn = <T extends StoreState>(
  store: T & Store<T>,
  key: string,
  computedValue: ComputedValue<any>
) => void;

let registerHook: ComputedRegisterFn | undefined;

/**
 * Install (or clear) the computed-registration hook.
 * Called by the history entry when time-travel support is loaded.
 */
export function setComputedRegisterHook(
  hook: ComputedRegisterFn | undefined
): void {
  registerHook = hook;
}

/**
 * Register a computed property definition when a hook is installed.
 * Safe no-op for store-only consumers.
 */
export function registerComputedDefinition<T extends StoreState>(
  store: T & Store<T>,
  key: string,
  computedValue: ComputedValue<any>
): void {
  registerHook?.(store, key, computedValue);
}
