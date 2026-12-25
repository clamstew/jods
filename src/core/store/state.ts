// This file will contain state-related logic from core.ts

import { isComputed } from "../computed-value";
import { StoreState } from "./types";
import { Signal } from "../../types";
import {
  createSignal,
  getCurrentSubscriber,
  holdReaders,
  setCurrentSubscriber,
} from "./signal";
import { deliver, type SubscriptionContext } from "./subscription";
import { getRawValue, holdAll, writeKey } from "./traps/helpers";
import { bumpStoreGen, STORE_QUIET } from "./store-meta";
import { debug } from "../../utils/debug";

/**
 * Get the current state by reading all signals (may include raw computed functions from signals)
 */
export const getState_impl = <T extends StoreState>(
  signals: Map<string, Signal<any>>
): T => {
  const state: Record<string, any> = {};
  // Skip tombstoned keys kept for computed rebind after delete.
  for (const [key, signal] of signals) {
    if (!(signal[0] as any).__del) state[key] = signal[0](); // __del: deleted tombstone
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
  { ck, proxy }: SubscriptionContext<T> // ck: definedComputedKeys
): T => {
  if (!ck.size) return state;
  const prev = getCurrentSubscriber();
  setCurrentSubscriber(null);
  const out: any = { ...state };
  for (const key of ck) {
    const value = out[key];
    try {
      if (isComputed(value)) out[key] = value(proxy);
    } catch {
      // It threw: leave the computed() itself there.
    }
  }
  setCurrentSubscriber(prev);
  return out;
};

/**
 * Update multiple properties at once
 */
export const setState_impl = <T extends StoreState>(
  partial: Partial<T>,
  sc: SubscriptionContext<T>, // sc: storeCtx
  target: T // proxy target kept in sync with signals (same as setTrap)
): { changedKeys: Set<string>; prevState: T; currentState: T } | null => {
  const { signals, ck, proxy, pb } = sc;
  const prevState = getState_impl<T>(signals);

  const changedKeys = new Set<string>();

  // First, collect all changed keys but don't notify yet
  const held = holdReaders(() => {
    for (const [key, value] of Object.entries(partial || {})) {
      // Computed keys are not writable via setState (json() includes them).
      // Assigning a new computed() replaces the definition.
      if (ck.has(key) && !isComputed(value)) {
        if (process.env.NODE_ENV !== "production") {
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
      // Inside a batch these are ordinary writes: the batch tells everyone once.
      if (sc[STORE_QUIET]) (proxy as any)[key] = raw;
      else if (writeKey(sc, target, key, raw)) changedKeys.add(key);
    }
  });

  if (!changedKeys.size) return null;

  // Bump before notify so json() inside setState subscribers sees the new gen.
  bumpStoreGen(sc);

  // As in notifySubscribersForProxySet: a write made while these run builds on
  // the new state.
  const currentState = getState_impl<T>(signals);
  pb.value = { ...currentState };
  const keys = [...changedKeys];
  deliver(sc, currentState, prevState, (deps) => keys.some((key) => deps.has(key)), holdAll(sc, held));
  return { changedKeys, prevState, currentState };
};

export function initializeStateAndSignals<T extends StoreState>(
  initialState: T,
  signals: Map<string, Signal<any>>,
  ck: Set<string> // ck: definedComputedKeys
) {
  for (const key of Object.keys(initialState)) {
    // A getter is a computed key too. Its first call is in
    // createStore(), which copies the values.
    const getter = Object.getOwnPropertyDescriptor(initialState, key)!.get;
    const value: any = getter ? undefined : initialState[key];
    if (getter || isComputed(value)) ck.add(key);
    signals.set(key, createSignal(value));
  }
}
