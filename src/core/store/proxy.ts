// This file will contain proxy-related logic from core.ts

import { StoreState, ProxyContext } from "./types";
import {
  createSignal,
  getCurrentSubscriber,
  beginSignalNotificationDeferral,
  endSignalNotificationDeferral,
  flushDeferredSignalNotifications,
} from "./signal";
import {
  SubscriptionContext,
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "./subscription";
import { getState_impl } from "./state";
import { STORE_NESTED, bumpStoreGen, STORE_QUIET } from "./store-meta";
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
    const path = objectToPath.get(target) || fallback;
    const dot = path.indexOf(".");
    return dot < 0 ? path : path.slice(0, dot);
  }

  /**
   * Bubble a nested mutation to whole-store / root-key subscribers (#72).
   * Always refreshes `pb` for the root key (array mutators / depth-1 deletes
   * replace the root signal via notifyParent) so later shallow COW notifies
   * see the nested change even with zero subscribers.
   */
  function notifyRootKeySubscribers(rootKey: string): void {
    // Whole-store readers (getState/toJSON/json) sit on every root signal.
    const rootSignal = context.signals.get(rootKey);
    if (rootSignal)
      (
        (rootSignal[0] as any).subscribers as Set<() => void> | undefined
      )?.forEach((cb) => (cb as any).__g && cb());
    const sc = context.sc;
    if (!sc) return;

    // Bump gen + mark nested writes for json() (0-subscriber safe).
    // A single root key would drop earlier nested writes to other keys.
    bumpStoreGen(sc);
    sc[STORE_NESTED] = true;

    if (sc[STORE_QUIET] || isBatchActive()) {
      if (rootSignal) recordBatchChange(rootKey, rootSignal[0]());
      // Own `._j` trackers stay off nested/root signals; queue them so a
      // foreign store's batch flush still notifies this store's subscribers
      // (nested writes/deletes/array mutators — top-level set already queues).
      queueStoreTrackersForKey(sc, rootKey);
      return;
    }

    const prev = sc.pb.value;
    const rootVal = context.signals.get(rootKey)?.[0]();
    // Nested mutations keep the same root object identity. Clone so global
    // subscribers see a changed root key (main passed the live proxy here).
    const nextRoot =
      rootVal !== null && typeof rootVal === "object"
        ? shallowClone(rootVal)
        : rootVal;
    const current = {
      ...(prev as object),
      [rootKey]: nextRoot,
    } as T;

    // Always notify so cross-store `.__pc` trackers flush even with 0 local
    // subscribers. Advance pb so later shallow COW notifies see nested writes.
    notifySubscribersForProxySet(sc, rootKey, current, prev);
    sc.pb.value = current;
  }

  /** Defer non-markDirty notifies across a nested signal sync, then flush once. */
  function deferFlush(work: () => void): void {
    beginSignalNotificationDeferral();
    try {
      work();
    } finally {
      endSignalNotificationDeferral();
    }
    flushDeferredSignalNotifications();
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
            const arrayPath = objectToPath.get(target);
            const arrayRoot = rootKeyOf(target);
            const nestedContainer =
              !!(arrayRoot && arrayPath && arrayPath.includes("."));
            const sync = () => {
              for (const [p, sig] of nestedSignals) {
                if (typeof p !== "symbol")
                  sig[1](p === "length" ? target.length : target[p as any]);
              }
              if (!nestedContainer && notifyParent) notifyParent();
            };
            if (!isBatchActive() && !context.sc?.[STORE_QUIET]) deferFlush(sync);
            else sync();
            if (arrayRoot) notifyRootKeySubscribers(arrayRoot);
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
          () => ((localSignal[0] as any).N = 1, localSignal[1](localSignal[0]())),
          nestedPath
        );
      },
      set(target, prop, newValue, _receiver) {
        // target is rawValue
        const key = String(prop);

        // Nested computed: register, then write the nested signal so readers
        // and markDirty see the new definition.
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
        const currentValue = localSignal[0]();
        const isArr = Array.isArray(target);
        const prevLen = isArr ? target.length : 0;

        // Mutate the raw target first so subscribers never see a signal value
        // that disagrees with the underlying object.
        Reflect.set(target, prop, rawNewValue);
        const lenChanged = isArr && target.length !== prevLen;
        if (!Object.is(currentValue, rawNewValue) || lenChanged) {
          const writeSignals = () => {
            if (isArr && prop === "length") {
              localSignal[1](target.length);
              nestedSignals.forEach((sig, p) => {
                if (p !== "length" && !(p in target)) sig[1](undefined);
              });
            } else {
              localSignal[1](rawNewValue);
              if (isArr) nestedSignals.get("length")?.[1](target.length);
            }
          };
          if (
            isArr &&
            context.sc &&
            !context.sc[STORE_QUIET] &&
            !isBatchActive()
          )
            deferFlush(writeSignals);
          else writeSignals();
          notifyRootKeySubscribers(rootKeyOf(target, key));
        }
        return true;
      },
      deleteProperty(target, prop) {
        // target is rawValue
        if (Reflect.deleteProperty(target, prop)) {
          // Deep nested: leaf write (markDirty) + root-key notify (own `._j`).
          // Depth-1: notifyParent writes the container signal so foreign `._j`
          // attached via `s.a` still paint (main parity); root-key notify covers
          // own trackers that stay off signals. Skip leaf write on depth-1 so
          // foreign readers of `s.a.b` (also on the root signal) are not doubled.
          const existing = nestedSignals.get(prop);
          const parentPath = objectToPath.get(target);
          const rootKey = rootKeyOf(target);
          if (existing) existing[1](undefined);
          nestedSignals.delete(prop);
          if (!(rootKey && parentPath && parentPath.includes(".")) && notifyParent)
            notifyParent();
          if (rootKey) notifyRootKeySubscribers(rootKey);
          return true;
        }
        return false;
      },
      has(target, prop) {
        if (prop === "__isProxy" || prop === "__raw") return true;
        return prop in target;
      },
    };

    const thisProxy = new Proxy(rawValue, handler);
    proxiedCache.set(rawValue, thisProxy);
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
