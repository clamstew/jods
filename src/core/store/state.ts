// This file will contain state-related logic from core.ts

import { isComputed } from "../computed-value";
import { Store, StoreState } from "./types";
import { Signal } from "../../types";
import {
  createSignal,
  getCurrentSubscriber,
  setCurrentSubscriber,
  untracked,
} from "./signal";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";
import { rebindLostSubs } from "./store-meta";

// Forward declaration for proxy to be used in getState_impl etc.
// This will need to be passed in or accessed differently once core.ts is refactored.
// For now, we'll assume it's available in the scope where these functions are called.
// let proxy: T & Store<T>; // This line will be problematic and needs to be addressed.

/**
 * Get the current state by reading all signals, with computed values unwrapped
 */
export const getStateWithComputedUnwrapped_impl = <T extends StoreState>(
  signals: Map<string, Signal<any>>,
  ck: Set<string>,
  proxy: T & Store<T> // Pass proxy as an argument
): T =>
  untracked(() => {
    const state: Record<string, any> = {};
    // Process signals (skip tombstoned keys kept for computed rebind after delete)
    for (const [key, signal] of signals.entries()) {
      if ((signal[0] as any).__del) continue;
      const valueFromSignal = signal[0]();
      // Unwrap computed values stored in signals (e.g., from initialState)
      if (isComputed(valueFromSignal)) {
        state[key] = valueFromSignal();
      } else {
        state[key] = valueFromSignal;
      }
    }
    // Process directly defined computed properties (which are getters on proxyTargetInstance)
    for (const key of ck) {
      // Ensure it wasn't already processed if it somehow got into signals too (defensive)
      if (!Object.prototype.hasOwnProperty.call(state, key)) {
        // Access the getter via the proxy to ensure full get trap logic (like dep tracking) runs
        state[key] = proxy[key as keyof T];
      }
    }
    return state as T;
  });

/**
 * Get the current state by reading all signals (may include raw computed functions from signals)
 */
export const getState_impl = <T extends StoreState>(
  signals: Map<string, Signal<any>>,
  ck: Set<string>,
  proxy: T & Store<T> // Pass proxy as an argument
): T =>
  untracked(() => {
    const state: Record<string, any> = {};
    // Process signals (skip tombstoned keys kept for computed rebind after delete)
    for (const [key, signal] of signals.entries()) {
      if ((signal[0] as any).__del) continue;
      state[key] = signal[0](); // Call read function, gets raw value from signal
    }
    // Process directly defined computed properties (getters provide evaluated value)
    for (const key of ck) {
      if (!Object.prototype.hasOwnProperty.call(state, key)) {
        // Access the getter via the proxy
        state[key] = proxy[key as keyof T];
      }
    }

    return state as T;
  });

/**
 * Update multiple properties at once
 */
export const setState_impl = <T extends StoreState>(
  partial: Partial<T>,
  signals: Map<string, Signal<any>>,
  ck: Set<string>,
  proxy: T & Store<T>, // Pass proxy
  pb: { value: T }, // Use a container for previousState
  sd: Map<any, Set<string>>, // For globals, busy, active
  globals: Set<any>,
  _busy: Set<any>,
  active: Set<any>,
  cbs: Map<any, () => void>,
  /** Store context — required to rebind computeds after delete→re-add. */
  sc?: object
): { changedKeys: Set<string>; prevState: T; currentState: T } | null => {
  const prevState = getState_impl(signals, ck, proxy);
  pb.value = { ...prevState };

  const changedKeys = new Set<string>();

  // First, collect all changed keys but don't notify yet
  for (const [key, value] of Object.entries(partial)) {
    let signal = signals.get(key);
    if (!signal) {
      // New property
      signal = createSignal(value);
      signals.set(key, signal);
      changedKeys.add(key); // Add to changedKeys because it's a new property
      // Same as set trap: restore markDirty listeners stashed on delete.
      if (sc) rebindLostSubs(sc, key, signal[0] as any);
    } else {
      // Existing / tombstoned-after-delete — revive like setTrap so
      // `"key" in store` and in-check computeds update after setState/history.
      const wasDeleted = !!(signal[0] as any).__del;
      if (wasDeleted) {
        delete (signal[0] as any).__del;
        (signal[0] as any).N = 1;
      }
      const existing = signal;
      const currentValue = untracked(() => existing[0]());
      if (wasDeleted || !Object.is(currentValue, value)) {
        existing[1](value); // write(value)
        changedKeys.add(key);
      }
    }
  }

  if (changedKeys.size === 0) return null;

  const currentState = getState_impl(signals, ck, proxy);

  // Process subscribers carefully to avoid duplicate notifications
  // We only want to notify each subscriber once, even if multiple keys changed
  const notifiedSubscribers = new Set();
  let firstError: unknown;

  // First notify subscribers with specific dependencies
  for (const [subscriber, deps] of sd.entries()) {
    // Skip if not active or already processing
    if (
      !active.has(subscriber) ||
      notifiedSubscribers.has(subscriber)
    ) {
      continue;
    }

    // Check if any of its dependencies changed
    let shouldNotify = false;
    for (const changedKey of changedKeys) {
      if (deps.has(changedKey)) {
        shouldNotify = true;
        break;
      }
    }

    if (shouldNotify) {
      const callback = cbs.get(subscriber);
      if (callback) {
        notifiedSubscribers.add(subscriber);
        try {
          callback();
        } catch (e) {
          if (firstError === undefined) firstError = e;
        }
      }
    }
  }

  // Then notify global subscribers that weren't already notified
  for (const subscriber of globals) {
    if (
      !active.has(subscriber) ||
      notifiedSubscribers.has(subscriber)
    ) {
      continue;
    }

    const callback = cbs.get(subscriber);
    if (callback) {
      notifiedSubscribers.add(subscriber);
      try {
        callback();
      } catch (e) {
        if (firstError === undefined) firstError = e;
      }
    } else if (typeof subscriber === "function") {
      // Direct call for the test case
      notifiedSubscribers.add(subscriber);
      try {
        subscriber(currentState, prevState);
      } catch (e) {
        if (firstError === undefined) firstError = e;
      }
    }
  }

  if (firstError !== undefined) throw firstError;
  return { changedKeys, prevState, currentState };
};

export function initializeStateAndSignals<T extends StoreState>(
  initialState: T,
  signals: Map<string, Signal<any>>,
  ck: Set<string>
) {
  for (const key of Object.keys(initialState)) {
    const descriptor = Object.getOwnPropertyDescriptor(initialState, key);

    // Check if this is a getter/computed property
    if (descriptor && descriptor.get) {
      // Register as a computed property
      ck.add(key);

      // Create a signal for this computed property to store its value
      signals.set(key, createSignal(undefined));

      if (
        process.env.NODE_ENV !== "production" &&
        activeTestHooks?.onComputedPropertyAdded
      ) {
        activeTestHooks.onComputedPropertyAdded(key, descriptor.get, {
          getCurrentSubscriber,
          setCurrentSubscriber,
        });
      }
    } else {
      const initialValue = initialState[key as keyof T];
      if (isComputed(initialValue)) {
        // Mark as a computed property
        ck.add(key);

        // Store the computed function directly in the signal
        // This ensures it's available for lookup by key later
        signals.set(key, createSignal(initialValue));

        if (
          process.env.NODE_ENV !== "production" &&
          activeTestHooks?.onComputedPropertyAdded
        ) {
          activeTestHooks.onComputedPropertyAdded(key, initialValue, {
            getCurrentSubscriber,
            setCurrentSubscriber,
          });
        }
      } else {
        // Cast to any to handle complex type inference with ComputedValue<T> extending T
        signals.set(key, createSignal(initialValue as any));
      }
    }
  }
}
