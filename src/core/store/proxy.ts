// This file will contain proxy-related logic from core.ts

import { StoreState, ProxyContext } from "./types";
import {
  createSignal,
  getCurrentSubscriber,
  flushIsolated,
} from "./signal";
import type { SubscriptionContext } from "./subscription";
import { STORE_NESTED, STORE_QUIET } from "./store-meta";
import {
  getRawValue,
  isPlainObject,
  arrayMutatorMethods,
  announce,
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
import { isBatchingStore } from "../batch-hook";

/** Immutable step in a nested path, shared by every object below it. */
interface PathStep {
  k: string; // k: key
  u?: PathStep; // u: up, the parent step; missing for a root key
  r: string; // r: root key
}

interface NestedNode {
  x: any; // x: proxy
  p?: PathStep; // p: path of the last read
}

const stepTo = (k: string, u?: PathStep): PathStep => ({ k, u, r: u ? u.r : k });

const pathOf = (step?: PathStep): string =>
  step ? (step.u ? pathOf(step.u) + "." : "") + step.k : "";

/**
 * Creates the proxy handler for the store instance.
 * The handler delegates to specialized trap functions for each proxy trap.
 */
export function createProxyHandler<T extends StoreState>(
  context: ProxyContext<T> & { sc: SubscriptionContext<T> }
) {
  // One record per nested raw object: its proxy and where it was last read.
  const nodes = new WeakMap<object, NestedNode>();

  /**
   * Bubble a nested mutation to whole-store / root-key subscribers (#72).
   * Always refreshes `pb` for the root key (array mutators / depth-1 deletes
   * replace the root signal via notifyParent) so later shallow COW notifies
   * see the nested change even with zero subscribers.
   */
  function notifyRootKeySubscribers(rootKey: string): void {
    // Whole-store readers (getState/toJSON/json) sit on every root signal.
    const rootSubs = (context.signals.get(rootKey)?.[0] as any)?.subscribers;
    if (rootSubs) for (const cb of rootSubs) if ((cb as any).__g) cb(); // __g: global dependency flag
    const sc = context.sc;
    if (!sc) return;

    // Nested root for json() structural sharing. Accumulate when multiple
    // roots are dirtied so a later json() rebuilds each (not only the last).
    const prevNested = sc[STORE_NESTED];
    sc[STORE_NESTED] =
      prevNested && prevNested !== rootKey ? true : rootKey;

    // Own `._j` trackers stay off nested/root signals; in a batch this queues
    // them, so a foreign store's flush still reaches this store's subscribers.
    announce(sc, rootKey, isBatchingStore(sc));
  }

  /**
   * Run a nested signal sync. Outside a batch, defer non-markDirty notifies
   * across it, then flush once.
   */
  function syncSignals(work: () => void): void {
    if (isBatchingStore(context.sc) || context.sc?.[STORE_QUIET]) work();
    else flushIsolated(work);
  }

  /**
   * Proxy already made for `value`, if any. A moved or shared subtree keeps its
   * proxy but may live under a new root key, so the path follows the last read
   * (#89 review).
   */
  function seenProxy(value: object, key: string, up?: PathStep): any {
    const node = nodes.get(value);
    if (!node) return;
    const step = node.p;
    if (!step || step.k !== key || step.u !== up)
      node.p = stepTo(key, up);
    return node.x;
  }

  // Create the makeReactive function for nested objects
  // Now accepts optional path for computed property tracking
  function makeReactiveImpl(
    value: any,
    notifyParent?: () => void,
    key?: string,
    up?: PathStep
  ): any {
    const rawValue = getRawValue(value);

    if (typeof rawValue !== "object" || !rawValue) return rawValue;

    const cached = key ? seenProxy(rawValue, key, up) : nodes.get(rawValue)?.x;
    if (cached) return cached;

    if (!isPlainObject(rawValue) && !Array.isArray(rawValue)) return rawValue;

    const node: NestedNode = {
      x: undefined,
      p: key ? stepTo(key, up) : undefined,
    };

    // Nested signals are lazy (#92): Map allocated on first tracked read only.
    let nestedSignals: Map<string | symbol, any> | undefined;

    const handler: ProxyHandler<any> = {
      get(target, prop, _receiver) {
        // target is rawValue
        if (prop === "__raw" || prop === "__isProxy") // __raw: raw nested value; __isProxy: nested proxy marker
          return prop === "__raw" ? target : true;

        const own = target[prop as any];
        if (
          typeof own === "function" &&
          Array.isArray(target) &&
          arrayMutatorMethods.includes(prop as string)
        ) {
          return function (...args: any[]) {
            // Args to array mutators should also be raw if they are objects/proxies
            const rawArgs = args.map(getRawValue);
            // Dev-only: warn about non-serializable values pushed/spliced into arrays
            if (process.env.NODE_ENV !== "production") {
              const parentPath = pathOf(node.p) || "state";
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
            context.sc?.bd?.(); // bd: batchDetach (before in-place write)
            const result = own.apply(target, rawArgs);
            const step = node.p; // before subscribers run: a read can move it
            syncSignals(() => {
              if (nestedSignals)
                for (const [p, sig] of nestedSignals) {
                  if (typeof p !== "symbol")
                    sig[1](p === "length" ? target.length : target[p as any]);
                }
              if (!step?.u) notifyParent?.();
            });
            if (step) notifyRootKeySubscribers(step.r);
            return result;
          };
        }

        // #92: untracked reads skip signal allocation (deep-write hot path).
        // This store's own subscribers depend on the root key, so they do not
        // need a nested signal either.
        const currentSub = getCurrentSubscriber() as any;
        // `k` still names this store after a tracker unsubscribed mid-run.
        const foreign =
          currentSub?._j && // _j: jods store tracker
          currentSub.k !== context.sc &&
          !context.sc?.cbMap?.get(currentSub);
        let localSignal = nestedSignals?.get(prop);
        if (!localSignal && currentSub && (foreign || !currentSub._j)) {
          localSignal = createSignal(
            prop in target ? getRawValue(own) : undefined,
            context.sc
          );
          (nestedSignals || (nestedSignals = new Map())).set(prop, localSignal);
        }
        const value = localSignal ? localSignal[0]() : getRawValue(own);

        // Foreign store tracker (`._j` not in this store's cbMap): register the
        // `__fw` wrapper on the nested signal (mirrors top-level getTrap).
        if (foreign) {
          const subs = localSignal[0].subscribers;
          subs.add(currentSub.__fw || currentSub); // __fw: foreign wrapper
          (currentSub._fx || (currentSub._fx = new Set())).add(subs); // _fx: foreign subscription sets
        }

        if (typeof value !== "object" || !value)
          return isComputed(value) ? (value as any).call(context.inst) : value;
        const key = String(prop);
        return (
          seenProxy(value, key, node.p) ||
          makeReactiveImpl(
            value,
            () => {
              if (localSignal) {
                localSignal[0].N = 1; // N: force write after revive
                localSignal[1](localSignal[0]());
              } else notifyParent?.();
            },
            key,
            node.p
          )
        );
      },
      set(target, prop, newValue, _receiver) {
        // target is rawValue
        const key = String(prop);

        // Nested computed: register, then write the nested signal so readers
        // and markDirty see the new definition.
        if (isComputed(newValue)) {
          if (context.inst)
            registerComputedDefinition(
              context.inst,
              pathOf(stepTo(key, node.p)),
              newValue
            );
        }
        const rawNewValue = getRawValue(newValue);

        if (process.env.NODE_ENV !== "production") {
          checkStoreStateSerializable(
            rawNewValue,
            pathOf(stepTo(key, node.p))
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
        context.sc?.bd?.(); // bd: batchDetach (before in-place write)
        Reflect.set(target, prop, rawNewValue);
        const lenChanged = isArr && target.length !== prevLen;
        if (!Object.is(currentValue, rawNewValue) || lenChanged) {
          const writeSignals = () => {
            if (isArr && prop === "length") {
              localSignal?.[1](target.length);
              for (const [p, sig] of nestedSignals!)
                if (p !== "length" && !(p in target)) sig[1](undefined);
            } else {
              localSignal?.[1](rawNewValue);
              if (isArr) nestedSignals!.get("length")?.[1](target.length);
            }
          };
          // No nested signals: nothing observes this object directly
          if (nestedSignals) {
            if (isArr) syncSignals(writeSignals);
            else writeSignals();
          }
          notifyRootKeySubscribers(node.p ? node.p.r : key);
        }
        return true;
      },
      deleteProperty(target, prop) {
        // target is rawValue
        context.sc?.bd?.(); // bd: batchDetach (before in-place write)
        if (Reflect.deleteProperty(target, prop)) {
          // Deep nested: leaf write (markDirty) + root-key notify (own `._j`).
          // Depth-1: notifyParent writes the container signal so foreign `._j`
          // attached via `s.a` still paint (main parity); root-key notify covers
          // own trackers that stay off signals. Skip leaf write on depth-1 so
          // foreign readers of `s.a.b` (also on the root signal) are not doubled.
          const existing = nestedSignals?.get(prop);
          if (existing) existing[1](undefined);
          nestedSignals?.delete(prop);
          if (!node.p?.u) notifyParent?.();
          if (node.p) notifyRootKeySubscribers(node.p.r);
          return true;
        }
        return false;
      },
      has: (target, prop) => prop === "__raw" || prop === "__isProxy" || prop in target,
    };

    nodes.set(rawValue, node);
    return (node.x = new Proxy(rawValue, handler));
  }

  // Create extended context to include makeReactive
  const extendedContext = {
    ...context,
    seenProxy,
    makeReactive: makeReactiveImpl,
    inst: context.inst || {},
  };

  // Return the proxy handler with all traps delegating to specialized functions
  return {
    get: (target: T, prop: string | symbol, receiver: any) => {
      // Always bind the live proxy as inst.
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
