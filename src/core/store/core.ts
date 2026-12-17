import { Signal, Subscriber } from "../../types";
// import { isComputed, ComputedValue } from "../computed"; // Removed as no longer used
import { Store, StoreContextOptions, StoreState, ProxyContext } from "./types";

import { initializeStateAndSignals } from "./state";
import { SubscriptionContext } from "./subscription";
import { createProxyHandler } from "./proxy";
import { checkStoreStateSerializable } from "./serializable";
import { STORE_BAG } from "./version";
import {
  batch,
  beginBatch,
  commitBatch,
  BatchStoreContext,
} from "../batch";

// Store type definitions

/**
 * Creates a reactive store with fine-grained updates via signals.
 * Properties track dependencies automatically; subscribers receive updates only for used properties.
 * @param initialState Initial store state
 * @param options Configuration options
 * @returns Mutable proxy object with Store interface
 */
export function createStore<T extends StoreState>(
  initialState: T,
  _options: StoreContextOptions = {}
): T & Store<T> {
  // Dev-only: warn about non-JSON-serializable initial state (stripped in prod builds)
  if (process.env.NODE_ENV !== "production") {
    checkStoreStateSerializable(initialState);
  }

  // Signals for reactive state
  const signals = new Map<string, Signal<any>>();
  // Keys that are getters that return computed values
  const definedComputedKeys = new Set<string>();

  // Initialize signals and computed properties
  initializeStateAndSignals(initialState, signals, definedComputedKeys);

  // Subscriber tracking
  const subscriberDeps = new Map<Subscriber<T>, Set<string>>();
  const allSubscribers = new Set<Subscriber<T>>();
  const trackingInProgress = new Set<Subscriber<T>>();
  const subscriberCallbacks = new Map<Subscriber<T>, () => void>();
  const callbackToSubscriber = new Map<() => void, Subscriber<T>>();
  const activeSubscriptions = new Set<Subscriber<T>>();
  const previousStateContainer = { value: {} as T };

  // Placeholder for the store proxy, which will be created below
  let storeProxy: T & Store<T>;

  // This context will be passed to the proxy handler.
  // It needs storeInstance, which is the proxy itself. We set it after the proxy is created.
  const liveProxyHandlerContext: ProxyContext<T> & {
    subscriptionContext: SubscriptionContext<T>;
  } = {
    signals,
    definedComputedKeys,
    subscriberDeps,
    previousStateContainer,
    storeInstance: null as any, // Will be set to storeProxy later
    subscriptionContext: null as any, // Will be set later
  };

  const subscriptionCtx: SubscriptionContext<T> = {
    signals,
    definedComputedKeys,
    storeProxy: null as any, // Will be set to storeProxy later
    previousStateContainer,
    subscriberDeps,
    allSubscribers,
    trackingInProgress,
    subscriberCallbacks,
    callbackToSubscriber,
    activeSubscriptions,
    suppressNotifications: false, // Initialize explicitly
  };

  // Assign subscriptionContext to the liveProxyHandlerContext
  liveProxyHandlerContext.subscriptionContext = subscriptionCtx;

  const handler = createProxyHandler<T>(liveProxyHandlerContext);
  const proxyTarget = { ...initialState } as T;

  storeProxy = new Proxy(proxyTarget, handler) as T & Store<T>;

  // Now that storeProxy is created, set it in the contexts that need it.
  liveProxyHandlerContext.storeInstance = storeProxy;
  subscriptionCtx.storeProxy = storeProxy;

  // Create the batch store context
  const batchStoreContext: BatchStoreContext<T> = {
    proxyContext: liveProxyHandlerContext,
    storeProxy,
  };

  // Attach batch API as non-enumerable own properties on the proxy target.
  // That keeps them off Object.keys / object spreads / json() snapshots, so
  // subscribers and snapshots no longer need delete-cleanup of these methods.
  // Defining on the target (not via the set trap) also avoids creating signals.
  Object.defineProperties(proxyTarget, {
    batch: {
      value: function <R>(fn: () => R, batchName?: string): R {
        return batch(batchStoreContext, fn, batchName);
      },
      writable: true,
      enumerable: false,
      configurable: true,
    },
    beginBatch: {
      value: function (batchName?: string): void {
        beginBatch(batchStoreContext, batchName);
      },
      writable: true,
      enumerable: false,
      configurable: true,
    },
    commitBatch: {
      value: function (): void {
        commitBatch();
      },
      writable: true,
      enumerable: false,
      configurable: true,
    },
  });

  // Snapshot initial state without going through the proxy. Spreading the
  // proxy would eagerly evaluate every computed key (via [[Get]]); keeping
  // creation lazy preserves memoization until the first real read.
  const initialSnapshot = {} as T;
  for (const [key, signal] of signals.entries()) {
    if (!definedComputedKeys.has(key)) {
      (initialSnapshot as any)[key] = signal[0]();
    }
  }
  previousStateContainer.value = initialSnapshot;

  // Hidden signal bag brands the store + feeds json() without proxy gets
  Object.defineProperty(proxyTarget, STORE_BAG, {
    value: { signals, computed: definedComputedKeys },
    enumerable: false,
    configurable: true,
  });

  return storeProxy;
}
