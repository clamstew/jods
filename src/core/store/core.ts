import { Signal } from "../../types";
// import { isComputed, ComputedValue } from "../computed"; // Removed as no longer used
import { Store, StoreState } from "./types";

import { getState_impl, initializeStateAndSignals } from "./state";
import { openWave, type SubscriptionContext } from "./subscription";
import { createProxyHandler } from "./proxy";
import { trackAll } from "./traps/helpers";
import { checkStoreStateSerializable } from "./serializable";
import { STORE_CTX, STORE_OWN } from "./store-meta";

// Store type definitions

/**
 * Creates a reactive store with fine-grained updates via signals.
 * Properties track dependencies automatically; subscribers receive updates only for used properties.
 * @param initialState Initial store state
 * @returns Mutable proxy object with Store interface
 */
export function createStore<T extends StoreState>(
  initialState: T
): T & Store<T> {
  // Dev-only: warn about non-JSON-serializable initial state (stripped in prod builds)
  if (process.env.NODE_ENV !== "production") {
    checkStoreStateSerializable(initialState);
  }

  // Signals for reactive state
  const signals = new Map<string, Signal<any>>();
  // Keys that are getters that return computed values
  const ck = new Set<string>(); // ck: definedComputedKeys

  // Initialize signals and computed properties
  initializeStateAndSignals(initialState, signals, ck);

  const sc: SubscriptionContext<T> = { // sc: subscriptionContext
    signals,
    ck,
    proxy: null as any, // set below: the proxy's handler needs this object
    // Holds each computed() itself. Reading it through the proxy would run it.
    pb: { value: getState_impl(signals) }, // pb: previousStateContainer
    ow: openWave,
    ta: trackAll,
    sd: new Map(), // sd: subscriberDeps
    globals: new Set(), // globals: allSubscribers
    busy: new Set(), // busy: trackingInProgress
    cbs: new Map(), // cbs: subscriberCallbacks
    cbMap: new Map(), // cbMap: callbackToSubscriber
    active: new Set(), // active: activeSubscriptions
  };
  for (const signal of signals.values()) (signal[0] as any).sc = sc;

  const target = { ...initialState };
  // Hidden context brand for tree-shakeable json() (symbol get passthrough)
  Object.defineProperty(target, STORE_CTX, { value: sc });
  Object.defineProperty(target, STORE_OWN, { value: sc });

  return (sc.proxy = new Proxy(target, createProxyHandler(sc)) as T & Store<T>);
}
