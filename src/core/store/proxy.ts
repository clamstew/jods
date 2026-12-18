// This file will contain proxy-related logic from core.ts

import { StoreState, ProxyContext } from "./types";
import { createSignal } from "./signal";
import {
  SubscriptionContext,
  notifySubscribersForProxySet,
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
import { isBatchingStore, recordBatchNestedRoot } from "../batch";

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
   * Always refreshes `pb` for the root key (array mutators / depth-1 deletes
   * replace the root signal via notifyParent) so later shallow COW notifies
   * see the nested change even with zero subscribers.
   */
  function notifyRootKeySubscribers(rootKey: string): void {
    const sc = context.sc;
    if (!sc) return;

    // Nested root for json() structural sharing. Accumulate when multiple
    // roots are dirtied so a later json() rebuilds each (not only the last).
    const prevNested = sc[STORE_NESTED];
    sc[STORE_NESTED] =
      prevNested && prevNested !== rootKey ? true : rootKey;

    // During batch, defer STORE_GEN bumps to the single flush (#90).
    if (isBatchingStore(sc)) {
      recordBatchNestedRoot(sc, rootKey);
      return;
    }
    if (sc[STORE_QUIET]) { bumpStoreGen(sc); return; }

    bumpStoreGen(sc);

    const prev = sc.pb.value;
    const rootVal = context.signals.get(rootKey)?.[0]();
    const current = {
      ...(prev as object),
      [rootKey]: rootVal,
    } as T;

    // 0-sub: still advance pb so a later subscriber / shallow write is correct.
    if (sc.active.size === 0) {
      sc.pb.value = current;
      return;
    }

    notifySubscribersForProxySet(sc, rootKey, current, prev);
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
    const cp = new Map<string | symbol, any>();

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
            // After mutation, the array (target) has changed structurally.
            // Top-level arrays still use notifyParent (clone into root signal).
            // Deeper arrays bubble to the root key without cloning (#72).
            cp.clear();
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

        if (isComputed(valueFromLocalSignal)) {
          return (valueFromLocalSignal as any).call(context.inst);
        }
        // Cache by prop + raw identity. On hit, still refresh objectToPath —
        // a moved/shared subtree keeps the same proxy but may live under a
        // new root key; nested writes attribute via objectToPath (#89 review).
        const parentPath = objectToPath.get(target);
        const childPath = parentPath
          ? `${parentPath}.${String(prop)}`
          : String(prop);
        const hit = cp.get(prop);
        if (hit && hit.__raw === valueFromLocalSignal) {
          if (valueFromLocalSignal && typeof valueFromLocalSignal === "object") {
            objectToPath.set(valueFromLocalSignal, childPath);
          }
          return hit;
        }
        const child = makeReactiveImpl(
          valueFromLocalSignal,
          () => localSignal[1](shallowClone(localSignal[0]())),
          childPath
        );
        if (child && child.__raw) cp.set(prop, child);
        return child;
      },
      set(target, prop, newValue, _receiver) {
        // target is rawValue
        const key = String(prop);

        // Check if this is a computed value being assigned
        if (isComputed(newValue)) {
          const parentPath = objectToPath.get(target);
          const nestedPath = parentPath ? `${parentPath}.${key}` : key;
          const rootStore = context.inst;
          if (rootStore) {
            registerComputedDefinition(rootStore, nestedPath, newValue);
          }
          Reflect.set(target, prop, newValue);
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

        Reflect.set(target, prop, rawNewValue);
        if (!Object.is(currentValue, rawNewValue)) {
          localSignal[1](rawNewValue);
          cp.delete(prop);
          notifyRootKeySubscribers(rootKeyOf(target, key));
        }
        return true;
      },
      deleteProperty(target, prop) {
        // target is rawValue
        if (Reflect.deleteProperty(target, prop)) {
          nestedSignals.delete(prop);
          cp.delete(prop);
          const parentPath = objectToPath.get(target);
          const rootKey = rootKeyOf(target);
          if (rootKey && parentPath && parentPath.includes(".")) {
            notifyRootKeySubscribers(rootKey);
          } else if (notifyParent) {
            // Depth-1: clone into root signal, then refresh pb / notify (#88).
            notifyParent();
            if (rootKey) notifyRootKeySubscribers(rootKey);
          }
          return true;
        }
        return false;
      },
      getOwnPropertyDescriptor(target, prop) {
        const d = Reflect.getOwnPropertyDescriptor(target, prop);
        if (d) d.configurable = true;
        return d;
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
