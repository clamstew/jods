// This file will contain state-related logic from core.ts

import { isComputed } from "../computed-value";
import { Store, StoreState } from "./types";
import { Signal } from "../../types";
import {
  createSignal,
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./signal";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";
import {
  notifySubscribersForProxySet,
  type SubscriptionContext,
} from "./subscription";
import { bumpStoreGen, STORE_SNAP } from "./store-meta";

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
): T => {
  const state: Record<string, any> = {};
  // Process signals
  for (const [key, signal] of signals.entries()) {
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
};

/**
 * Get the current state by reading all signals (may include raw computed functions from signals)
 */
export const getState_impl = <T extends StoreState>(
  signals: Map<string, Signal<any>>,
  ck: Set<string>,
  proxy: T & Store<T> // Pass proxy as an argument
): T => {
  const state: Record<string, any> = {};
  // Process signals
  for (const [key, signal] of signals.entries()) {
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
};

/**
 * Update multiple properties at once
 */
export const setState_impl = <T extends StoreState>(
  partial: Partial<T>,
  signals: Map<string, Signal<any>>,
  ck: Set<string>,
  proxy: T & Store<T>,
  pb: { value: T },
  sc: SubscriptionContext<T>
): { changedKeys: Set<string>; prevState: T; currentState: T } | null => {
  const prevState = getState_impl(signals, ck, proxy);
  pb.value = { ...prevState };

  const changedKeys = new Set<string>();

  for (const [key, value] of Object.entries(partial)) {
    let signal = signals.get(key);
    if (!signal) {
      signal = createSignal(value);
      signals.set(key, signal);
      changedKeys.add(key);
    } else {
      const currentValue = signal[0]();
      if (!Object.is(currentValue, value)) {
        signal[1](value);
        changedKeys.add(key);
      }
    }
  }

  if (changedKeys.size === 0) return null;

  const currentState = getState_impl(signals, ck, proxy);
  bumpStoreGen(sc);
  notifySubscribersForProxySet(sc, changedKeys, currentState, prevState);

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
