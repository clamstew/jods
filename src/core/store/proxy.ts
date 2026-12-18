// This file will contain proxy-related logic from core.ts

import { StoreState, ProxyContext } from "./types";
import { createSignal, getCurrentSubscriber } from "./signal";
import {
  SubscriptionContext,
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "./subscription";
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
    const path = objectToPath.get(target);
    if (!path) return fallback;
    const dot = path.indexOf(".");
    return dot === -1 ? path : path.slice(0, dot);
  }

  /**
   * Bubble a nested mutation to whole-store / root-key subscribers (#72).
   * Skips work when nobody is subscribed; records the root key under batch.
   */
  function notifyRootKeySubscribers(rootKey: string): void {
    const sc = context.sc;
    if (!sc) return;

    // Bump gen + record nested root key for json() (0-subscriber safe).
    bumpStoreGen(sc);
    sc[STORE_NESTED] = rootKey;

    if (sc[STORE_QUIET] || isBatchActive()) {
      const rootSignal = context.signals.get(rootKey);
      if (rootSignal) recordBatchChange(rootKey, rootSignal[0]());
      // Own `._j` trackers stay off nested/root signals; queue them so a
      // foreign store's batch flush still notifies this store's subscribers
      // (nested writes/deletes/array mutators — top-level set already queues).
      queueStoreTrackersForKey(sc, rootKey);
      return;
    }

    // active.size === 0 still goes through notify so cross-store `.__pc`
    // trackers flagged during nested writes are flushed.
    notifySubscribersForProxySet(
      sc,
      rootKey,
      sc.proxy,
      sc.pb.value
    );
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
                  prop === "splice" &&
                  i < 2 &&
                  typeof rawArgs[i] === "number"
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
            // Length may be observed via a nested signal (computed(() => arr.length)).
            // Mutators change length without going through the set trap — update it.
            const lengthSignal = nestedSignals.get("length");
            if (lengthSignal) {
              lengthSignal[1](target.length);
            }
            // After mutation, the array (target) has changed structurally.
            // Top-level arrays still use notifyParent (clone into root signal).
            // Deeper arrays bubble to the root key without cloning (#72).
            const arrayPath = objectToPath.get(target);
            const arrayRoot = rootKeyOf(target);
            if (arrayRoot && arrayPath && arrayPath.includes(".")) {
              notifyRootKeySubscribers(arrayRoot);
            } else if (notifyParent) {
              notifyParent(); // bumps root signal (computed markDirty)
              if (arrayRoot) notifyRootKeySubscribers(arrayRoot);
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

        // Nested computed assignment (supported for history / nested paths).
        // Must update the nested signal so readers/markDirty see the new definition.
        if (isComputed(newValue)) {
          const parentPath = objectToPath.get(target);
          const nestedPath = parentPath ? `${parentPath}.${key}` : key;
          const rootStore = context.inst;
          if (rootStore) {
            registerComputedDefinition(rootStore, nestedPath, newValue);
          }
          Reflect.set(target, prop, newValue);
          const localSignal = getSignalForProp(target, prop);
          if (!Object.is(localSignal[0](), newValue)) {
            localSignal[1](newValue);
            notifyRootKeySubscribers(rootKeyOf(target, key));
          }
          return true;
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

        if (!Object.is(currentValue, rawNewValue)) {
          localSignal[1](rawNewValue);
          Reflect.set(target, prop, rawNewValue);
          // Whole-store / root-key subscribers must see nested writes (#72).
          notifyRootKeySubscribers(rootKeyOf(target, key));
        } else {
          Reflect.set(target, prop, rawNewValue);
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
          const deep =
            !!(rootKey && parentPath && parentPath.includes("."));
          if (deep) {
            if (existing) existing[1](undefined);
            nestedSignals.delete(prop);
            notifyRootKeySubscribers(rootKey!);
          } else {
            nestedSignals.delete(prop);
            if (notifyParent) notifyParent();
            if (rootKey) notifyRootKeySubscribers(rootKey);
          }
          return true;
        }
        return false;
      },
      has(target, prop) {
        if (prop === "__isProxy" || prop === "__raw") return true;
        return prop in target;
      },
      ownKeys(target) {
        return Reflect.ownKeys(target);
      },
      getOwnPropertyDescriptor(target, prop) {
        const descriptor = Reflect.getOwnPropertyDescriptor(target, prop);
        if (descriptor) {
          descriptor.configurable = true; // Ensure properties can be reconfigured for reactivity
        }
        return descriptor;
      },
    };

    const thisProxy = new Proxy(rawValue, handler);
    proxiedCache.set(rawValue, thisProxy);

    // Initialize signals for existing properties AFTER caching the proxy
    if (isPlainObject(rawValue)) {
      for (const key in rawValue) {
        if (Object.prototype.hasOwnProperty.call(rawValue, key)) {
          getSignalForProp(rawValue, key);
        }
      }
    }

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
