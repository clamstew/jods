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
import { STORE_NESTED, bumpStoreGen, STORE_QUIET } from "./store-meta";
import {
  getRawValue,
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
import { isBatchActive, isBatchingStore } from "../batch";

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
    return path.split(".", 1)[0];
  }

  /**
   * Bubble a nested mutation to whole-store / root-key subscribers (#72).
   * Always refreshes `pb` for the root key (array mutators / depth-1 deletes
   * replace the root signal via notifyParent) so later shallow COW notifies
   * see the nested change even with zero subscribers.
   */
  function notifyRootKeySubscribers(rootKey: string): void {
    // Whole-store readers (getState/toJSON/json) sit on every root signal.
    const rootSubs = (context.signals.get(rootKey)?.[0] as any)?.subscribers;
    if (rootSubs) for (const cb of rootSubs) if ((cb as any).__g) cb();
    const sc = context.sc;
    if (!sc) return;

    // Nested root for json() structural sharing. Accumulate when multiple
    // roots are dirtied so a later json() rebuilds each (not only the last).
    const prevNested = sc[STORE_NESTED];
    sc[STORE_NESTED] =
      prevNested && prevNested !== rootKey ? true : rootKey;

    // During batch, defer STORE_GEN bumps to the single flush (#90).
    if (isBatchingStore(sc)) {
      // Own `._j` trackers stay off nested/root signals; queue them so a
      // foreign store's batch flush still notifies this store's subscribers.
      queueStoreTrackersForKey(sc, rootKey);
      return;
    }
    bumpStoreGen(sc);
    // COW from pb so later shallow notifies see nested writes.
    if (!sc[STORE_QUIET]) notifySubscribersForProxySet(sc, rootKey);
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

    if (typeof rawValue !== "object" || !rawValue || (rawValue as any).__isProxy)
      return rawValue;

    if (currentPath) objectToPath.set(rawValue, currentPath);

    // Check if we have a cached proxy for this raw value
    const cached = proxiedCache.get(rawValue);
    if (cached) return cached;

    if (!isPlainObject(rawValue) && !Array.isArray(rawValue)) return rawValue;

    // Nested signals are lazy (#92): Map allocated on first tracked read only.
    let nestedSignals: Map<string | symbol, any> | undefined;

    const handler: ProxyHandler<any> = {
      get(target, prop, _receiver) {
        // target is rawValue
        if (prop === "__raw" || prop === "__isProxy")
          return prop === "__raw" ? target : true;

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
                  parentPath + "[]"
                );
              }
            }
            const result = originalMethod.apply(target, rawArgs);
            if (nestedSignals)
              for (const sig of nestedSignals.values()) sig[0].cp = 0;
            const arrayPath = objectToPath.get(target);
            const arrayRoot = rootKeyOf(target);
            const nestedContainer = arrayPath?.includes(".");
            const sync = () => {
              if (nestedSignals)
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

        // #92: untracked reads skip signal allocation (deep-write hot path).
        const currentSub = getCurrentSubscriber() as any;
        let localSignal = nestedSignals?.get(prop);
        let valueFromLocalSignal: any;
        if (localSignal) valueFromLocalSignal = localSignal[0]();
        else if (currentSub) {
          localSignal = createSignal(
            prop in target ? getRawValue(target[prop as any]) : undefined
          );
          (nestedSignals || (nestedSignals = new Map())).set(prop, localSignal);
          valueFromLocalSignal = localSignal[0]();
        } else valueFromLocalSignal = getRawValue(target[prop as any]);

        // Foreign store tracker (`._j` not in this store's cbMap): register the
        // `__fw` wrapper on the nested signal (mirrors top-level getTrap).
        if (localSignal && currentSub?._j && !context.sc?.cbMap?.get(currentSub)) {
          const subs = (localSignal[0] as any).subscribers;
          subs.add(currentSub.__fw || currentSub);
          (currentSub._fx || (currentSub._fx = new Set())).add(subs);
        }

        if (isComputed(valueFromLocalSignal)) {
          return (valueFromLocalSignal as any).call(context.inst);
        }
        // Cache by prop + raw identity. On hit, still refresh objectToPath —
        // a moved/shared subtree keeps the same proxy but may live under a
        // new root key; nested writes attribute via objectToPath (#89 review).
        const parentPath = objectToPath.get(target);
        const childPath = (parentPath ? parentPath + "." : "") + String(prop);
        const hit = localSignal?.[0].cp;
        if (hit && hit.__raw === valueFromLocalSignal) {
          objectToPath.set(valueFromLocalSignal, childPath);
          return hit;
        }
        const child = makeReactiveImpl(
          valueFromLocalSignal,
          () => {
            if (localSignal) {
              (localSignal[0] as any).N = 1;
              localSignal[1](localSignal[0]());
            } else notifyParent?.();
          },
          childPath
        );
        if (child?.__raw && localSignal) localSignal[0].cp = child;
        return child;
      },
      set(target, prop, newValue, _receiver) {
        // target is rawValue
        const key = String(prop);

        // Nested computed: register, then write the nested signal so readers
        // and markDirty see the new definition.
        if (isComputed(newValue)) {
          const parentPath = objectToPath.get(target);
          const nestedPath = (parentPath ? parentPath + "." : "") + key;
          if (context.inst)
            registerComputedDefinition(context.inst, nestedPath, newValue);
        }

        const rawNewValue = getRawValue(newValue);

        if (process.env.NODE_ENV !== "production") {
          const parentPath = objectToPath.get(target);
          checkStoreStateSerializable(
            rawNewValue,
            (parentPath ? parentPath + "." : "") + key
          );
        }

        // #92: never allocate signals on write; update only if observed.
        const localSignal = nestedSignals?.get(prop);
        const currentValue = localSignal
          ? localSignal[0]()
          : target[prop as any];
        const isArr = Array.isArray(target);
        const prevLen = isArr ? target.length : 0;

        // Mutate the raw target first so subscribers never see a signal value
        // that disagrees with the underlying object.
        Reflect.set(target, prop, rawNewValue);
        const lenChanged = isArr && target.length !== prevLen;
        if (!Object.is(currentValue, rawNewValue) || lenChanged) {
          const writeSignals = () => {
            if (isArr && prop === "length") {
              localSignal?.[1](target.length);
              if (nestedSignals)
                for (const [p, sig] of nestedSignals) {
                  if (p !== "length" && !(p in target)) sig[1](undefined);
                }
            } else {
              localSignal?.[1](rawNewValue);
              if (isArr) nestedSignals?.get("length")?.[1](target.length);
            }
          };
          if (isArr && context.sc && !context.sc[STORE_QUIET] && !isBatchActive())
            deferFlush(writeSignals);
          else writeSignals();
          if (localSignal) localSignal[0].cp = 0;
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
          const existing = nestedSignals?.get(prop);
          if (existing) existing[0].cp = 0;
          const parentPath = objectToPath.get(target);
          const rootKey = rootKeyOf(target);
          if (existing) existing[1](undefined);
          nestedSignals?.delete(prop);
          if (!parentPath?.includes(".") && notifyParent)
            notifyParent();
          if (rootKey) notifyRootKeySubscribers(rootKey);
          return true;
        }
        return false;
      },
      has: (target, prop) => prop === "__raw" || prop === "__isProxy" || prop in target,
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
