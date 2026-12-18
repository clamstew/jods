// This file will contain proxy-related logic from core.ts

import { StoreState, ProxyContext } from "./types";
import {
  createSignal,
  getCurrentSubscriber,
  beginSignalNotificationDeferral,
  endSignalNotificationDeferral,
  flushDeferredSignalNotifications,
  untracked,
} from "./signal";
import {
  SubscriptionContext,
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "./subscription";
import { getState_impl } from "./state";
import {
  STORE_NESTED,
  bumpStoreGen,
  STORE_QUIET,
  enterStoreWrite,
  exitStoreWrite,
} from "./store-meta";
import {
  getRawValue,
  shallowClone,
  isPlainObject,
  arrayMutatorMethods,
  getTrap,
  setTrap,
  deletePropertyTrap,
  hasTrap,
  ownKeysTrap,
  getOwnPropertyDescriptorTrap,
} from "./traps";
import { isComputed } from "../computed-value";
import { registerComputedDefinition } from "../computed-hooks";
import { checkStoreStateSerializable } from "./serializable";
import { isBatchActive, recordBatchChange } from "../batch";

/**
 * Creates the proxy handler for the store instance.
 * The handler delegates to specialized trap functions for each proxy trap.
 */
export function createProxyHandler<T extends StoreState>(
  context: ProxyContext<T> & { sc: SubscriptionContext<T> }
) {
  // Create a proxiedCache WeakMap to store references to already proxied objects
  const proxiedCache = new WeakMap<object, any>();

  // Track paths for nested objects (for computed registry + root-key notify)
  const objectToPath = new WeakMap<object, string>();

  function rootKeyOf(target: object, fallback = ""): string {
    const path = objectToPath.get(target);
    if (!path) return fallback;
    const dot = path.indexOf(".");
    return dot === -1 ? path : path.slice(0, dot);
  }

  /** Mark which root key json() must rebuild; set before any subscriber flush. */
  function markNestedRoot(rootKey: string): void {
    const sc = context.sc;
    if (sc) sc[STORE_NESTED] = rootKey;
  }

  /**
   * End a notify wave: advance STORE_GEN so the next write is not __gen-deduped,
   * and re-assert STORE_NESTED so a later json() at the new gen still rebuilds
   * (subscribers may have cleared the marker while caching under the prior gen).
   */
  function closeNotifyWave(rootKey?: string): void {
    const sc = context.sc;
    if (!sc) return;
    bumpStoreGen(sc);
    if (rootKey) sc[STORE_NESTED] = rootKey;
  }

  /** Defer signal notifies around `work`, flush once, then `after` (before rethrow). */
  function deferFlush(sc: object, work: () => void, after: () => void): void {
    beginSignalNotificationDeferral();
    try {
      work();
    } finally {
      endSignalNotificationDeferral();
    }
    bumpStoreGen(sc);
    let err: unknown;
    try {
      flushDeferredSignalNotifications();
    } catch (e) {
      err = e;
    }
    after();
    if (err !== undefined) throw err;
  }

  /** Nested mutate notify (#72). `bumped` = caller already bumpStoreGen'd. */
  function notifyRootKeySubscribers(rootKey: string, bumped = false): void {
    const sc = context.sc;
    if (!sc) return;
    if (!bumped) bumpStoreGen(sc);
    sc[STORE_NESTED] = rootKey;
    if (sc[STORE_QUIET] || isBatchActive()) {
      const rootSignal = context.signals.get(rootKey);
      if (rootSignal) recordBatchChange(rootKey, rootSignal[0](), sc);
      // Own `._j` trackers stay off nested/root signals; queue them so a
      // foreign store's batch flush still notifies this store's subscribers
      // (nested writes/deletes/array mutators — top-level set already queues).
      queueStoreTrackersForKey(sc, rootKey);
      return;
    }
    try {
      // active.size === 0 still goes through notify so cross-store `.__pc`
      // trackers flagged during nested writes are flushed. Pass a raw snapshot
      // so subscriber cur/prev stay structuredClone-safe.
      notifySubscribersForProxySet(
        sc,
        rootKey,
        getState_impl(sc.signals, sc.ck, sc.proxy),
        sc.pb.value
      );
    } finally {
      closeNotifyWave(rootKey);
    }
  }

  // Create the makeReactive function for nested objects
  // Now accepts optional path for computed property tracking
  function makeReactiveImpl(
    value: any,
    notifyParent?: () => void,
    currentPath?: string
  ): any {
    const rawValue = getRawValue(value);

    if (
      typeof rawValue !== "object" ||
      rawValue === null ||
      (rawValue as any).__isProxy === true
    ) {
      return rawValue;
    }

    if (currentPath && rawValue) {
      objectToPath.set(rawValue, currentPath);
    }

    // Check if we have a cached proxy for this raw value
    if (proxiedCache.has(rawValue)) {
      return proxiedCache.get(rawValue);
    }

    if (!isPlainObject(rawValue) && !Array.isArray(rawValue)) {
      return rawValue;
    }

    // IMPORTANT: Create and cache the proxy FIRST to handle circular dependencies
    const nestedSignals = new Map<string | symbol, any>();

    const getSignalForProp = (
      target: any, // raw target
      prop: string | symbol
    ): any => {
      let signal = nestedSignals.get(prop);
      if (!signal) {
        const initialPropValue =
          prop in target ? target[prop as any] : undefined;
        // Signal stores raw value
        signal = createSignal(getRawValue(initialPropValue));
        nestedSignals.set(prop, signal);
      }
      return signal;
    };

    const handler: ProxyHandler<any> = {
      get(target, prop, _receiver) {
        // target is rawValue
        if (prop === "__isProxy") return true;
        if (prop === "__raw") return target;

        if (
          Array.isArray(target) &&
          typeof prop === "string" &&
          arrayMutatorMethods.includes(prop)
        ) {
          const originalMethod = target[prop as any];
          return function (...args: any[]) {
            // Args to array mutators should also be raw if they are objects/proxies
            const rawArgs = args.map(getRawValue);
            // Dev-only: warn about non-serializable values pushed/spliced into arrays
            if (process.env.NODE_ENV !== "production") {
              const parentPath = objectToPath.get(target) || "state";
              for (let i = 0; i < rawArgs.length; i++) {
                // Methods like splice pass index/deleteCount before items
                if (
                  (prop === "sort" && typeof rawArgs[i] === "function") ||
                  (prop === "splice" &&
                    i < 2 &&
                    typeof rawArgs[i] === "number")
                ) {
                  continue;
                }
                checkStoreStateSerializable(
                  rawArgs[i],
                  `${parentPath}[]`
                );
              }
            }
            const result = originalMethod.apply(target, rawArgs);
            const sc = context.sc;
            const n = !!(sc && !sc[STORE_QUIET] && !isBatchActive());
            // Defer non-__m (store) callbacks across the sync so subscribers
            // never observe a torn index/length mix; branded markDirty still runs.
            // Also defer notifyParent so markDirty from the container write does
            // not fire store trackingCallbacks a second time after flush.
            const syncSignals = () => {
              for (const [p, sig] of nestedSignals) {
                if (typeof p !== "symbol")
                  sig[1](p === "length" ? target.length : target[p as any]);
              }
            };
            const arrayPath = objectToPath.get(target);
            const arrayRoot = rootKeyOf(target);
            const nestedContainer =
              !!(arrayRoot && arrayPath && arrayPath.includes("."));
            const prevWrite = sc ? enterStoreWrite(sc) : null;
            try {
              if (n) {
                if (arrayRoot) markNestedRoot(arrayRoot);
                deferFlush(
                  sc!,
                  () => {
                    syncSignals();
                    if (!nestedContainer && notifyParent) notifyParent();
                  },
                  () => {
                    if (arrayRoot) notifyRootKeySubscribers(arrayRoot, true);
                    else closeNotifyWave();
                  }
                );
              } else {
                syncSignals();
                if (nestedContainer) {
                  notifyRootKeySubscribers(arrayRoot!, false);
                } else if (notifyParent) {
                  notifyParent();
                  if (arrayRoot) notifyRootKeySubscribers(arrayRoot, false);
                }
              }
            } finally {
              if (sc) exitStoreWrite(prevWrite);
            }
            return result;
          };
        }

        const localSignal = getSignalForProp(target, prop);
        const valueFromLocalSignal = localSignal[0](); // This is a raw value

        // Foreign store tracker (`._j` not in this store's cbMap): register the
        // `__fw` wrapper on the nested signal (mirrors top-level getTrap).
        const currentSub = getCurrentSubscriber();
        if (currentSub && (currentSub as any)._j) {
          const own = context.sc?.cbMap?.get(currentSub);
          if (!own) {
            const subs = (localSignal[0] as any).subscribers as
              | Set<() => void>
              | undefined;
            if (subs) {
              const sub = currentSub as any;
              const wrap = (sub.__fw as (() => void) | undefined) || sub;
              subs.add(wrap);
              const fx = (sub._fx || (sub._fx = new Set())) as Set<
                Set<() => void>
              >;
              fx.add(subs);
            }
          }
        }

        // Build the nested path for this property (use dynamically looked up parent path)
        const parentPath = objectToPath.get(target);
        const nestedPath = parentPath
          ? `${parentPath}.${String(prop)}`
          : String(prop);

        // Check if the value is a computed property - auto-invoke it
        if (isComputed(valueFromLocalSignal)) {
          // Get the store instance for 'this' context
          const inst = context.inst;
          return (valueFromLocalSignal as any).call(inst);
        }

        // Recursively make the raw value reactive for return.
        // The notifyParent for this level is a function that triggers the current signal
        // indicating that the object ITSELF (valueFromLocalSignal) has changed internally.
        return makeReactiveImpl(
          valueFromLocalSignal,
          () => localSignal[1](shallowClone(localSignal[0]())),
          nestedPath
        );
      },
      set(target, prop, newValue, _receiver) {
        // target is rawValue
        const key = String(prop);

        // Nested computed: register, then fall through so the nested signal
        // is written (readers/markDirty see the new definition).
        if (isComputed(newValue)) {
          const parentPath = objectToPath.get(target);
          const nestedPath = parentPath ? `${parentPath}.${key}` : key;
          if (context.inst) {
            registerComputedDefinition(context.inst, nestedPath, newValue);
          }
        }

        const rawNewValue = getRawValue(newValue);

        if (process.env.NODE_ENV !== "production") {
          const parentPath = objectToPath.get(target);
          checkStoreStateSerializable(
            rawNewValue,
            parentPath ? `${parentPath}.${key}` : key
          );
        }

        const localSignal = getSignalForProp(target, prop);
        const currentValue = untracked(() => localSignal[0]());
        const isArr = Array.isArray(target);
        const prevLen = isArr ? target.length : 0;

        // Mutate the raw target first so subscribers / getState never see a
        // signal value that disagrees with the underlying object.
        Reflect.set(target, prop, rawNewValue);
        const lenChanged = isArr && target.length !== prevLen;
        // Value-equal writes can still grow an array (`arr[5] = undefined`).
        if (!Object.is(currentValue, rawNewValue) || lenChanged) {
          const rk = rootKeyOf(target, key);
          const sc = context.sc;
          const n = !!(sc && !sc[STORE_QUIET] && !isBatchActive());
          const writeSignals = () => {
            // Array length assignment coerces ("1" → 1); publish the live length.
            if (isArr && prop === "length") {
              localSignal[1](target.length);
              for (const [p, sig] of nestedSignals) {
                // Clear observed slots no longer present (incl. non-index keys).
                if (typeof p === "string" && p !== "length" && !(p in target)) {
                  sig[1](undefined);
                }
              }
            } else {
              localSignal[1](rawNewValue);
              if (isArr) nestedSignals.get("length")?.[1](target.length);
            }
          };
          const prevWrite = sc ? enterStoreWrite(sc) : null;
          try {
            if (isArr && n) {
              if (rk) markNestedRoot(rk);
              deferFlush(
                sc!,
                writeSignals,
                () => {
                  if (rk) notifyRootKeySubscribers(rk, true);
                  else closeNotifyWave();
                }
              );
            } else {
              if (rk) markNestedRoot(rk);
              if (n) bumpStoreGen(sc!);
              writeSignals();
              notifyRootKeySubscribers(rk, n);
            }
          } finally {
            if (sc) exitStoreWrite(prevWrite);
          }
        }
        return true;
      },
      deleteProperty(target, prop) {
        if (Reflect.deleteProperty(target, prop)) {
          // Notify through the existing signal before dropping it so computeds
          // subscribed to this path are dirtied (same as a write to undefined).
          // Defer container notify with the slot write so markDirty queues store
          // trackingCallbacks once (avoids signal write + notifyParent double).
          // Depth-1: notifyParent writes the container signal so foreign `._j`
          // attached via `s.a` still paint; root-key notify covers own trackers
          // that stay off signals.
          const existing = nestedSignals.get(prop);
          const parentPath = objectToPath.get(target);
          const rootKey = rootKeyOf(target);
          const sc = context.sc;
          const n = !!(sc && !sc[STORE_QUIET] && !isBatchActive());
          const nestedContainer =
            !!(rootKey && parentPath && parentPath.includes("."));
          const prevWrite = sc ? enterStoreWrite(sc) : null;
          try {
            if (n) {
              if (rootKey) markNestedRoot(rootKey);
              deferFlush(
                sc!,
                () => {
                  if (existing) existing[1](undefined);
                  nestedSignals.delete(prop);
                  if (!nestedContainer && notifyParent) notifyParent();
                },
                () => {
                  // Deep nested: nrk delivers + closes. Depth-1: flush already
                  // delivered via notifyParent; just close the wave.
                  if (nestedContainer) notifyRootKeySubscribers(rootKey!, true);
                  else if (rootKey) notifyRootKeySubscribers(rootKey, true);
                  else closeNotifyWave(rootKey);
                }
              );
            } else {
              if (existing) existing[1](undefined);
              nestedSignals.delete(prop);
              if (nestedContainer) {
                notifyRootKeySubscribers(rootKey!);
              } else {
                if (notifyParent) notifyParent();
                if (rootKey) notifyRootKeySubscribers(rootKey);
              }
            }
          } finally {
            if (sc) exitStoreWrite(prevWrite);
          }
          return true;
        }
        return false;
      },
      has(target, prop) {
        if (prop === "__isProxy" || prop === "__raw") return true;
        return prop in target;
      },
      // No nested gOPD: array length is non-configurable (Proxy invariant).
    };

    const thisProxy = new Proxy(rawValue, handler);
    proxiedCache.set(rawValue, thisProxy);

    // No eager nested signal init (lazy getSignalForProp; see gOPD note).

    return thisProxy;
  }

  // Create extended context to include makeReactive and proxiedCache
  const extendedContext = {
    ...context,
    proxiedCache,
    makeReactive: makeReactiveImpl,
    inst: context.inst || {},
  };

  // Return the proxy handler with all traps delegating to specialized functions
  return {
    get: (target: T, prop: string | symbol, receiver: any) => {
      // Always bind the live proxy as inst. Batch API methods are
      // attached via defineProperty (non-enumerable) and no longer go through
      // the set trap, so we can't rely on a prior set to populate this.
      extendedContext.inst = receiver;
      return getTrap(extendedContext, target, prop, receiver);
    },

    set: (target: T, prop: string | symbol, value: any, receiver: any) => {
      extendedContext.inst = receiver;
      return setTrap(extendedContext, target, prop, value, receiver);
    },

    deleteProperty: (target: T, prop: string | symbol) => {
      return deletePropertyTrap(extendedContext, target, prop);
    },

    has: (target: T, prop: string | symbol) => {
      return hasTrap(extendedContext, target, prop);
    },

    ownKeys: (target: T) => {
      return ownKeysTrap(extendedContext, target);
    },

    getOwnPropertyDescriptor: (target: T, prop: string | symbol) => {
      return getOwnPropertyDescriptorTrap(extendedContext, target, prop);
    },
  };
}
