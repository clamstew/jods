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
import { STORE_CTX } from "./store-meta";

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
    if (!(signal[0] as any).__del) state[key] = signal[0]();
  }
  for (const key of ck) {
    if (!Object.hasOwn(state, key)) state[key] = proxy[key as keyof T];
  }

  return state as T;
};

/**
 * Evaluate `computed()` keys on a subscriber snapshot without tracking.
 * Nested objects keep identity unless a nested computed must be unwrapped.
 * Plain functions are left as-is. `getState()` stays raw.
 */
export const snapshotForSubscriber = <T extends StoreState>(
  state: T,
  proxy: T & Store<T>
): T => {
  if (!state || typeof state !== "object") return state;
  const prev = getCurrentSubscriber();
  if (prev) setCurrentSubscriber(null);
  try {
    const seen = new WeakMap<object, any>();
    const out: Record<string, any> = {};
    seen.set(state as object, out);
    for (const key of Object.keys(state))
      out[key] = unwrapSnapValue((state as any)[key], proxy, seen);
    return out as T;
  } catch {
    return state;
  } finally {
    if (prev) setCurrentSubscriber(prev);
  }
};

/** Sticky flag: store has ever held a computed(), including nested values. */
export function noteStoreComputed(
  sc: { hc?: number } | null | undefined,
  value?: any
): void {
  if (!sc || sc.hc) return;
  if (
    isComputed(value) ||
    (value && typeof value === "object" && snapHasComputed(value, new WeakSet()))
  )
    sc.hc = 1; // hc: hasComputed
}

function snapOwnValue(obj: object, key: PropertyKey): any {
  const desc = Object.getOwnPropertyDescriptor(obj, key);
  return desc && "value" in desc ? desc.value : undefined;
}

function snapHasComputed(value: any, seen: WeakSet<object>): boolean {
  if (isComputed(value)) return true;
  if (value === null || typeof value !== "object" || seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    const list = value as any[];
    for (let i = 0; i < list.length; i++)
      if (i in list && snapHasComputed(list[i], seen)) return true;
    return false;
  }
  for (const key of Object.keys(value))
    if (snapHasComputed(snapOwnValue(value, key), seen)) return true;
  return false;
}

function unwrapSnapValue(value: any, proxy: any, seen: WeakMap<object, any>): any {
  if (isComputed(value)) {
    try {
      return value(proxy);
    } catch {
      return value;
    }
  }
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  const arr = Array.isArray(value);
  if (!arr) {
    const proto = Object.getPrototypeOf(value);
    if (proto && proto !== Object.prototype) return value;
  }
  let copy: any;
  if (arr) {
    const list = value as any[];
    for (let i = 0; i < list.length; i++) {
      if (!(i in list)) continue;
      const next = unwrapSnapValue(list[i], proxy, seen);
      if (next !== list[i]) {
        if (!copy) {
          copy = list.slice();
          seen.set(list, copy);
        }
        copy[i] = next;
      }
    }
  } else {
    const obj = value as Record<string, any>;
    for (const key of Object.keys(obj)) {
      const raw = snapOwnValue(obj, key);
      const next = unwrapSnapValue(raw, proxy, seen);
      if (next !== raw) {
        if (!copy) {
          copy = { ...obj };
          seen.set(obj, copy);
        }
        copy[key] = next;
      }
    }
  }
  if (!copy) seen.set(value, value);
  return copy || value;
}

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
  globals: Set<any>,
  active: Set<any>,
  cbs: Map<any, () => void> // cbs: subscriberCallbacks
): { changedKeys: Set<string>; prevState: T; currentState: T } | null => {
  const prevState = getState_impl(signals, ck, proxy);
  pb.value = { ...prevState };

  const changedKeys = new Set<string>();

  // First, collect all changed keys but don't notify yet
  for (const [key, value] of Object.entries(partial)) {
    // Read-only computed keys are not writable via setState (json() includes them).
    if (ck.has(key)) continue;
    const raw = getRawValue(value);
    noteStoreComputed((proxy as any)[STORE_CTX], raw);
    let signal = signals.get(key);
    if (!signal) {
      // New property
      signal = createSignal(raw);
      signals.set(key, signal);
      changedKeys.add(key); // Add to changedKeys because it's a new property
    } else {
      // Existing / tombstoned-after-delete — revive like setTrap so
      // `"key" in store` and in-check computeds update after setState/history.
      const wasDeleted = !!(signal[0] as any).__del;
      if (wasDeleted) {
        delete (signal[0] as any).__del;
        (signal[0] as any).N = 1; // N: force write after revive
      }
      const currentValue = signal[0]();
      if (wasDeleted || !Object.is(currentValue, raw)) {
        signal[1](raw); // write(raw)
        changedKeys.add(key);
      }
    }
  }

  if (!changedKeys.size) return null;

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
        const hc = sc?.hc; // hc: hasComputed
        const cur = hc ? snapshotForSubscriber(currentState, proxy) : currentState;
        subscriber(cur, (hc && sc.pe) || prevState);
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
