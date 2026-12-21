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
import { getRawValue } from "./traps/helpers";
import { STORE_CTX, bumpStoreGen } from "./store-meta";
import { debug } from "../../utils/debug";

// Forward declaration for proxy to be used in getState_impl etc.
// This will need to be passed in or accessed differently once core.ts is refactored.
// For now, we'll assume it's available in the scope where these functions are called.
// let proxy: T & Store<T>; // This line will be problematic and needs to be addressed.

/**
 * Get the current state by reading all signals, with computed values unwrapped
 */
export const getStateWithComputedUnwrapped_impl = <T extends StoreState>(
  signals: Map<string, Signal<any>>,
  ck: Set<string>, // ck: definedComputedKeys
  proxy: T & Store<T> // Pass proxy as an argument
): T => {
  const state: Record<string, any> = {};
  // Process signals (skip tombstoned keys kept for computed rebind after delete)
  for (const [key, signal] of signals) {
    if ((signal[0] as any).__del) continue; // __del: deleted tombstone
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
    if (!Object.hasOwn(state, key)) {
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
  ck: Set<string>, // ck: definedComputedKeys
  proxy: T & Store<T> // Pass proxy as an argument
): T => {
  const state: Record<string, any> = {};
  // Skip tombstoned keys kept for computed rebind after delete.
  for (const [key, signal] of signals) {
    if (!(signal[0] as any).__del) state[key] = signal[0](); // __del: deleted tombstone
  }
  for (const key of ck) {
    if (!Object.hasOwn(state, key)) state[key] = proxy[key as keyof T];
  }

  return state as T;
};

/**
 * Evaluate tracked top-level `computed()` keys on a subscriber snapshot
 * without tracking. Nested objects keep identity. Nested computed keys
 * stay as wrappers. Plain functions are left as-is. `getState()` stays raw.
 */
export const snapshotForSubscriber = <T extends StoreState>(
  state: T,
  proxy: T & Store<T>,
  ck: Set<string> // ck: definedComputedKeys
): T => {
  if (!ck.size || !state || typeof state !== "object") return state;
  const prev = getCurrentSubscriber();
  if (prev) setCurrentSubscriber(null);
  try {
    const out = { ...(state as object) } as T;
    for (const key of ck) {
      const value = (state as any)[key];
      if (!isComputed(value)) continue;
      try {
        (out as any)[key] = value(proxy);
      } catch {
        (out as any)[key] = value;
      }
    }
    return out;
  } catch {
    return state;
  } finally {
    if (prev) setCurrentSubscriber(prev);
  }
};

/**
 * Update multiple properties at once
 */
export const setState_impl = <T extends StoreState>(
  partial: Partial<T>,
  signals: Map<string, Signal<any>>,
  ck: Set<string>, // ck: definedComputedKeys
  proxy: T & Store<T>, // Pass proxy
  pb: { value: T }, // pb: previousStateContainer
  sd: Map<any, Set<string>>, // sd: subscriberDeps
  globals: Set<any>, // globals: allSubscribers
  active: Set<any>, // active: activeSubscriptions
  cbs: Map<any, () => void>, // cbs: subscriberCallbacks
  target: T // proxy target kept in sync with signals (same as setTrap)
): { changedKeys: Set<string>; prevState: T; currentState: T } | null => {
  const prevState = getState_impl(signals, ck, proxy);
  pb.value = { ...prevState };

  const changedKeys = new Set<string>();

  // First, collect all changed keys but don't notify yet
  for (const [key, value] of Object.entries(partial)) {
    // Computed keys are not writable via setState (json() includes them).
    // Assigning a new computed() is handled by the proxy set trap first.
    if (ck.has(key)) {
      if (process.env.NODE_ENV !== "production" && !isComputed(value)) {
        const definition = Reflect.get(target, key);
        if (
          !(
            isComputed(definition) &&
            typeof (definition as any).set === "function"
          )
        ) {
          debug.warn(
            "store",
            `setState ignored read-only computed key "${key}"`
          );
        }
      }
      continue;
    }
    const raw = getRawValue(value);
    let signal = signals.get(key);
    if (!signal) {
      // New property
      signal = createSignal(raw, (proxy as any)[STORE_CTX]);
      signals.set(key, signal);
      Reflect.set(target, key, raw);
      changedKeys.add(key); // Add to changedKeys because it's a new property
    } else {
      // Existing / tombstoned-after-delete — revive like setTrap so
      // `"key" in store` and in-check computeds update after setState/history.
      const wasDeleted = !!(signal[0] as any).__del; // __del: deleted tombstone
      if (wasDeleted) {
        delete (signal[0] as any).__del; // __del: deleted tombstone
        (signal[0] as any).N = 1; // N: force write after revive
      }
      const currentValue = signal[0]();
      if (wasDeleted || !Object.is(currentValue, raw)) {
        signal[1](raw); // write(raw)
        changedKeys.add(key);
      }
      Reflect.set(target, key, raw);
    }
  }

  if (!changedKeys.size) return null;

  // Bump before notify so json() inside setState subscribers sees the new gen.
  const sc = (proxy as any)[STORE_CTX]; // sc: storeCtx
  if (sc) bumpStoreGen(sc);

  const currentState = getState_impl(signals, ck, proxy);

  const notified = new Set();
  let firstError: unknown;
  const run = (subscriber: any, snap: boolean) => {
    if (!active.has(subscriber) || notified.has(subscriber)) return;
    const callback = cbs.get(subscriber);
    if (!callback && !(snap && typeof subscriber === "function")) return;
    notified.add(subscriber);
    try {
      if (callback) callback();
      else {
        const sc = (proxy as any)[STORE_CTX];
        const cur = ck.size
          ? snapshotForSubscriber(currentState, proxy, ck)
          : currentState;
        subscriber(cur, (ck.size && sc?.pe) || prevState);
        if (sc) sc.pe = cur;
      }
    } catch (e) {
      firstError ??= e;
    }
  };

  for (const [subscriber, deps] of sd) {
    for (const changedKey of changedKeys) {
      if (deps.has(changedKey)) {
        run(subscriber, false);
        break;
      }
    }
  }
  for (const subscriber of globals) run(subscriber, true);

  // Re-read live state so a reentrant write during delivery is not overwritten.
  pb.value = getState_impl(signals, ck, proxy);

  if (firstError !== undefined) throw firstError;
  return { changedKeys, prevState, currentState };
};

export function initializeStateAndSignals<T extends StoreState>(
  initialState: T,
  signals: Map<string, Signal<any>>,
  ck: Set<string> // ck: definedComputedKeys
) {
  for (const key of Object.keys(initialState)) {
    const descriptor = Object.getOwnPropertyDescriptor(initialState, key);

    // Check if this is a getter/computed property
    if (descriptor?.get) {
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

        if (
          process.env.NODE_ENV !== "production" &&
          activeTestHooks?.onComputedPropertyAdded
        ) {
          activeTestHooks.onComputedPropertyAdded(key, initialValue, {
            getCurrentSubscriber,
            setCurrentSubscriber,
          });
        }
      }
      // Cast to any to handle complex type inference with ComputedValue<T> extending T
      signals.set(key, createSignal(initialValue as any));
    }
  }
}
