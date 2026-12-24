// This file will contain proxy-related logic from core.ts

import { StoreState, ProxyContext } from "./types";
import {
  createSignal,
  getCurrentSubscriber,
  holdReaders,
} from "./signal";
import type { SubscriptionContext } from "./subscription";
import { STORE_CTX, STORE_NESTED } from "./store-meta";
import {
  getRawValue,
  isPlainObject,
  arrayMutatorMethods,
  announce,
  observe,
  bumpKeys,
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

/** Slot in an object's nested signals for its list of keys. */
const KEYS = /*#__PURE__*/ Symbol();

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
  function notifyRootKeySubscribers(
    rootKey: string,
    held?: Set<() => void>
  ): void {
    // Whole-store readers (getState/toJSON/json) sit on every root signal.
    const rootSubs = (context.signals.get(rootKey)?.[0] as any)?.subscribers;
    if (rootSubs) for (const cb of rootSubs) if ((cb as any).__g) cb(); // __g: global dependency flag
    const sc = context.sc;

    // Nested root for json() structural sharing. Accumulate when multiple
    // roots are dirtied so a later json() rebuilds each (not only the last).
    const prevNested = sc[STORE_NESTED];
    sc[STORE_NESTED] =
      prevNested && prevNested !== rootKey ? true : rootKey;

    // Own `._j` trackers stay off nested/root signals; in a batch this queues
    // them, so a foreign store's flush still reaches this store's subscribers.
    announce(sc, rootKey, isBatchingStore(sc), held);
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
    // The raw object is the key, also for a proxy of another store: with stores
    // that hold each other, a new proxy per level would never end.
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

    // The running reader, if it needs a nested signal. This store's own
    // subscribers do not: they depend on the root key. `k` still names this
    // store after a tracker unsubscribed mid-run.
    const outsider = () => {
      const sub = getCurrentSubscriber() as any;
      // _j: jods store tracker; k: subscriptionContext
      if (!sub?._j || (sub.k !== context.sc && !context.sc.cbMap.has(sub)))
        return sub;
    };

    // #92: signals are made for readers only, never on a write.
    const watch = (prop: string | symbol, value: any, sub: any) => {
      let signal = (nestedSignals ||= new Map()).get(prop);
      if (!signal)
        nestedSignals.set(prop, (signal = createSignal(value, context.sc)));
      observe(signal, sub);
    };

    // Array methods ask `index in array` once per item, so remember the last
    // computed: it stays subscribed for good. (Trackers are dropped and added
    // again on every run.)
    let seen: any;
    const trackKeys = () => {
      const sub = outsider();
      if (!sub || sub === seen) return;
      watch(KEYS, 0, sub);
      if (sub.__m) seen = sub; // __m: markDirty brand
    };

    // Dev-only: `value` is another store, or a part of one. That store checks
    // what is written, so one mistake gives one warning.
    const otherStore = () => value !== rawValue || value[STORE_CTX];

    const handler: ProxyHandler<any> = {
      get(target, prop, _receiver) {
        // target is rawValue
        if (prop === "__raw" || prop === "__isProxy") // __raw: raw nested value; __isProxy: nested proxy marker
          return prop === "__raw" ? getRawValue(target) : true;

        const own = target[prop as any];
        if (prop === STORE_CTX) return own; // `target` is a store, and json() asks for it
        if (
          typeof own === "function" &&
          Array.isArray(target) &&
          arrayMutatorMethods.includes(prop as string)
        ) {
          return function (...args: any[]) {
            // Args to array mutators should also be raw if they are objects/proxies
            const rawArgs = args.map(getRawValue);
            // Dev-only: warn about non-serializable values pushed/spliced into arrays
            if (process.env.NODE_ENV !== "production" && !otherStore()) {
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
                  parentPath + "[]",
                  context.sc
                );
              }
            }
            context.sc.bd?.(); // bd: batchDetach, before an in-place write
            const result = own.apply(target, rawArgs);
            const step = node.p; // before subscribers run: a read can move it
            const held = holdReaders(() => {
              if (nestedSignals)
                for (const [p, sig] of nestedSignals) {
                  if (typeof p !== "symbol")
                    sig[1](p === "length" ? target.length : target[p as any]);
                }
              bumpKeys(nestedSignals?.get(KEYS));
              if (!step?.u) notifyParent?.();
            });
            notifyRootKeySubscribers(step!.r, held);
            return result;
          };
        }

        const sub = outsider();
        // `target` may be another store, or a part of one: then `own` was read
        // through that store, which tracks it, and stays its proxy, so writes reach
        // both. The signal only wakes the reader: its value would be old when the
        // other store was written by its own name.
        if (sub) watch(prop, own, sub);

        if (typeof own !== "object" || !own)
          return isComputed(own) ? (own as any).call(context.inst) : own;
        const key = String(prop);
        return (
          seenProxy(own, key, node.p) ||
          makeReactiveImpl(
            own,
            () => {
              const signal = nestedSignals?.get(prop);
              if (signal) signal[1](target[prop as any], 1);
              else notifyParent?.();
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

        if (process.env.NODE_ENV !== "production" && !otherStore()) {
          checkStoreStateSerializable(
            rawNewValue,
            pathOf(stepTo(key, node.p)),
            context.sc
          );
        }

        // #92: never allocate signals on write; update only if observed.
        const localSignal = nestedSignals?.get(prop);
        const currentValue = target[prop as any];
        const isArr = Array.isArray(target);
        const prevLen = isArr ? target.length : 0;
        const added = !Object.hasOwn(target, prop);

        // Mutate the raw target first so subscribers never see a signal value
        // that disagrees with the underlying object.
        context.sc.bd?.(); // bd: batchDetach, before an in-place write
        Reflect.set(target, prop, rawNewValue);
        const lenChanged = isArr && target.length !== prevLen;
        if (added || lenChanged || !Object.is(currentValue, rawNewValue)) {
          const writeSignals = () => {
            if (isArr && prop === "length") {
              localSignal?.[1](target.length);
              for (const [p, sig] of nestedSignals!)
                if (p !== "length" && !(p in target)) sig[1](undefined);
            } else {
              localSignal?.[1](rawNewValue);
              if (isArr) nestedSignals!.get("length")?.[1](target.length);
            }
            if (added || lenChanged) bumpKeys(nestedSignals!.get(KEYS));
          };
          // No nested signals: nothing observes this object directly
          notifyRootKeySubscribers(
            node.p!.r,
            nestedSignals && holdReaders(writeSignals)
          );
        }
        return true;
      },
      deleteProperty(target, prop) {
        // target is rawValue
        const had = Object.hasOwn(target, prop);
        context.sc.bd?.(); // bd: batchDetach, before an in-place write
        if (!Reflect.deleteProperty(target, prop)) return false;
        if (had) {
          const held =
            nestedSignals &&
            holdReaders(() => {
              const signal = nestedSignals!.get(prop);
              if (signal) {
                // Every reader hears about it and reads again, so none is left
                // on the dropped signal.
                nestedSignals!.delete(prop);
                signal[1](undefined, 1);
              }
              bumpKeys(nestedSignals!.get(KEYS));
            });
          notifyRootKeySubscribers(node.p!.r, held);
        }
        return true;
      },
      has(target, prop) {
        if (prop === "__raw" || prop === "__isProxy") return true;
        trackKeys();
        return prop in target;
      },
      ownKeys(target) {
        trackKeys();
        return Reflect.ownKeys(target);
      },
      getOwnPropertyDescriptor(target, prop) {
        trackKeys();
        return Reflect.getOwnPropertyDescriptor(target, prop);
      },
    };

    nodes.set(rawValue, node);
    return (node.x = new Proxy(value, handler));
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
