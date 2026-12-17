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
  busy: Set<any>,
  active: Set<any>,
  cbs: Map<any, () => void>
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
    } else {
      // Existing property
      const currentValue = signal[0]();
      if (!Object.is(currentValue, value)) {
        signal[1](value); // write(value)
        changedKeys.add(key);
      }
    }
  }

  if (changedKeys.size === 0) return null;

  const currentState = getState_impl(signals, ck, proxy);

  // Process subscribers carefully to avoid duplicate notifications
  // We only want to notify each subscriber once, even if multiple keys changed
  const notifiedSubscribers = new Set();

  // First notify subscribers with specific dependencies
  for (const [subscriber, deps] of sd.entries()) {
    // Skip if not active or already processing
    if (
      !active.has(subscriber) ||
      busy.has(subscriber) ||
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
        callback();
      }
    }
  }

  // Then notify global subscribers that weren't already notified
  for (const subscriber of globals) {
    if (
      !active.has(subscriber) ||
      busy.has(subscriber) ||
      notifiedSubscribers.has(subscriber)
    ) {
      continue;
    }

    const callback = cbs.get(subscriber);
    if (callback) {
      notifiedSubscribers.add(subscriber);
      callback();
    } else if (typeof subscriber === "function") {
      // Direct call for the test case
      notifiedSubscribers.add(subscriber);
      subscriber(currentState, prevState);
    }
  }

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
