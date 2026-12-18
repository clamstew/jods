import { Signal, Subscriber } from "../../types";
// import { isComputed, ComputedValue } from "../computed"; // Removed as no longer used
import { Store, StoreContextOptions, StoreState, ProxyContext } from "./types";

import { initializeStateAndSignals } from "./state";
import { SubscriptionContext } from "./subscription";
import { createProxyHandler } from "./proxy";
import { checkStoreStateSerializable } from "./serializable";
import { STORE_CTX, STORE_QUIET } from "./store-meta";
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
  const ck = new Set<string>();

  // Initialize signals and computed properties
  initializeStateAndSignals(initialState, signals, ck);

  // Subscriber tracking
  const sd = new Map<Subscriber<T>, Set<string>>();
  const globals = new Set<Subscriber<T>>();
  const busy = new Set<Subscriber<T>>();
  const cbs = new Map<Subscriber<T>, () => void>();
  const cbMap = new Map<() => void, Subscriber<T>>();
  const active = new Set<Subscriber<T>>();
  const pb = { value: {} as T };

  // Placeholder for the store proxy, which will be created below
  let proxy: T & Store<T>;

  // This context will be passed to the proxy handler.
  // It needs inst, which is the proxy itself. We set it after the proxy is created.
  const liveProxyHandlerContext: ProxyContext<T> & {
    sc: SubscriptionContext<T>;
  } = {
    signals,
    ck,
    sd,
    pb,
    inst: null as any, // Will be set to proxy later
    sc: null as any, // Will be set later
  };

  const subscriptionCtx: SubscriptionContext<T> = {
    signals,
    ck,
    proxy: null as any, // Will be set to proxy later
    pb,
    sd,
    globals,
    busy,
    cbs,
    cbMap,
    active,
    [STORE_QUIET]: false, // Initialize explicitly
  };

  // Assign sc to the liveProxyHandlerContext
  liveProxyHandlerContext.sc = subscriptionCtx;

  const handler = createProxyHandler<T>(liveProxyHandlerContext);
  const proxyTarget = { ...initialState } as T;

  proxy = new Proxy(proxyTarget, handler) as T & Store<T>;

  // Now that proxy is created, set it in the contexts that need it.
  liveProxyHandlerContext.inst = proxy;
  subscriptionCtx.proxy = proxy;

  // Create the batch store context
  const batchStoreContext: BatchStoreContext<T> = {
    pc: liveProxyHandlerContext,
    proxy,
  };

  // Attach batch API as non-enumerable own properties on the proxy target.
  // That keeps them off Object.keys / object spreads / json() snapshots, so
  // subscribers and snapshots no longer need delete-cleanup of these methods.
  // Defining on the target (not via the set trap) also avoids creating signals.
  // configurable:true required — proxy getOwnPropertyDescriptor must match target
  const batchProps: PropertyDescriptorMap = {
    batch: {
      value: function <R>(fn: () => R, batchName?: string): R {
        return batch(batchStoreContext, fn, batchName);
      },
      enumerable: false,
      configurable: true,
    },
    beginBatch: {
      value: function (batchName?: string): void {
        beginBatch(batchStoreContext, batchName);
      },
      enumerable: false,
      configurable: true,
    },
    commitBatch: {
      value: function (): void {
        commitBatch();
      },
      enumerable: false,
      configurable: true,
    },
  };
  Object.defineProperties(proxyTarget, batchProps);

  // Snapshot initial state without going through the proxy. Spreading the
  // proxy would eagerly evaluate every computed key (via [[Get]]); keeping
  // creation lazy preserves memoization until the first real read.
  // Include computed keys as their signal-held definitions so COW notify
  // snapshots keep the same key set as getState (#91 review).
  const initialSnapshot = {} as T;
  for (const [key, signal] of signals.entries()) {
    (initialSnapshot as any)[key] = signal[0]();
  }
  pb.value = initialSnapshot;

  // Hidden context brand for tree-shakeable json() (symbol get passthrough)
  Object.defineProperty(proxyTarget, STORE_CTX, {
    value: subscriptionCtx,
    enumerable: false,
  });

  return proxy;
}
