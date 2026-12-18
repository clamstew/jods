import { isComputed } from "../computed-value";
import { Store, StoreState } from "./types";
import { Signal } from "../../types";
import {
  createSignal,
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./signal";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";

export const getStateWithComputedUnwrapped_impl = <T extends StoreState>(
  signals: Map<string, Signal<any>>,
  ck: Set<string>,
  proxy: T & Store<T>
): T => {
  const state: Record<string, any> = {};
  for (const [key, signal] of signals) {
    const v = signal[0]();
    state[key] = isComputed(v) ? v() : v;
  }
  for (const key of ck) {
    if (!(key in state)) state[key] = proxy[key as keyof T];
  }
  return state as T;
};

/**
 * Get the current state by reading all signals (may include raw computed functions from signals)
 */
export const getState_impl = <T extends StoreState>(
  signals: Map<string, Signal<any>>,
  ck: Set<string>,
  proxy: T & Store<T>
): T => {
  const state: Record<string, any> = {};
  for (const [key, signal] of signals) {
    state[key] = signal[0]();
  }
  for (const key of ck) {
    if (!(key in state)) state[key] = proxy[key as keyof T];
  }
  return state as T;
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
