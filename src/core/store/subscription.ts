// This file will contain subscription-related logic from core.ts

import { Subscriber, Unsubscribe, Signal } from "../../types";
import { Store, StoreState } from "./types";
import { debug } from "../../utils/debug";
import { setCurrentSubscriber } from "./signal";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";
import { getState_impl } from "./state";
import { STORE_GEN, STORE_SNAP, STORE_QUIET } from "./store-meta";
import { shallowClone } from "./traps/helpers";

export interface SubscriptionContext<T extends StoreState> {
  signals: Map<string, Signal<any>>;
  ck: Set<string>;
  proxy: T & Store<T>;
  pb: { value: T };
  sd: Map<Subscriber<T>, Set<string>>;
  globals: Set<Subscriber<T>>;
  busy: Set<Subscriber<T>>;
  cbs: Map<Subscriber<T>, () => void>;
  cbMap: Map<() => void, Subscriber<T>>;
  active: Set<Subscriber<T>>;
  [STORE_QUIET]?: boolean;
  [STORE_SNAP]?: { current: T; previous: T } | null;
  [STORE_GEN]?: number;
  [k: symbol]: any;
}

/**
 * Subscribe to store changes with automatic dependency tracking
 */
export const subscribe_impl = <T extends StoreState>(
  subscriber: Subscriber<T>,
  context: SubscriptionContext<T>,
  options?: { skipInitialCall?: boolean }
): Unsubscribe => {
  context.active.add(subscriber);
  if (!context.sd.has(subscriber)) {
    context.sd.set(subscriber, new Set());
  }
  context.busy.add(subscriber);

  const trackingCallback = () => {
    if (
      context.busy.has(subscriber) ||
      !context.active.has(subscriber)
    ) {
      return;
    }
    // Self-dedupe when both signal.write and notifySubscribersForProxySet fire.
    const gen = context[STORE_GEN] ?? 0;
    if ((trackingCallback as any).__gen === gen && gen !== 0) {
      return;
    }
    (trackingCallback as any).__gen = gen;

    context.busy.add(subscriber);
    try {
      let snap = context[STORE_SNAP];
      if (!snap) {
        snap = {
          current: getState_impl(context.signals, context.ck, context.proxy),
          previous: context.pb.value,
        };
        context[STORE_SNAP] = snap;
      }
      subscriber(snap.current, snap.previous);
    } finally {
      context.busy.delete(subscriber);
    }
  };

  context.cbs.set(subscriber, trackingCallback);
  context.cbMap.set(trackingCallback, subscriber);

  if (!options?.skipInitialCall) {
    const previous = context.pb.value;
    const current = getState_impl(context.signals, context.ck, context.proxy);
    context[STORE_SNAP] = { current, previous };

    try {
      setCurrentSubscriber(trackingCallback);
      subscriber(current, previous);
      setCurrentSubscriber(null);
    } finally {
      context[STORE_SNAP] = null;
    }

    debug.log(
      "store",
      `Initial subscriber deps: [${[
        ...(context.sd.get(subscriber) || []),
      ].join(", ")}] `
    );
    if ((context.sd.get(subscriber)?.size || 0) === 0) {
      context.globals.add(subscriber);
    }
    // Seed __gen so the first signal.write after subscribe dedupes against
    // the post-bump notifySubscribersForProxySet wave ([1,1,…] not [2,1,…]).
    (trackingCallback as any).__gen = context[STORE_GEN] ?? 0;
  }
  context.busy.delete(subscriber);

  return () => {
    debug.log("store", "Unsubscribing subscriber");
    context.active.delete(subscriber);
    context.globals.delete(subscriber);

    const callback = context.cbs.get(subscriber);
    if (callback) {
      context.cbMap.delete(callback);

      context.signals.forEach((signal) => {
        const signalSubscribers = (signal[0] as any).subscribers as
          | Set<() => void>
          | undefined;
        if (signalSubscribers) {
          signalSubscribers.delete(callback);
        }
      });
    }

    context.sd.delete(subscriber);
    context.cbs.delete(subscriber);
  };
};

export const notifySubscribersForProxySet = <T extends StoreState>(
  context: SubscriptionContext<T>,
  changedKey: string,
  currentState?: T,
  previousState?: T
) => {
  if (context[STORE_QUIET] === true) return;

  const previous = previousState ?? context.pb.value;
  let current = currentState as T;
  if (currentState === undefined) {
    // Full getState when the changed key is itself a computed (#91).
    // Plain-key COW must still carry computed keys so subscribers see the
    // same key set as getState (initial pb may omit ck until first full snap).
    if (context.ck.has(changedKey)) {
      current = getState_impl(context.signals, context.ck, context.proxy);
    } else {
      current = {
        ...(previous as object),
        [changedKey]: context.signals.get(changedKey)?.[0](),
      } as T;
      if (context.ck.size > 0) {
        for (const k of context.ck) {
          if (!(k in (current as object))) {
            const sig = context.signals.get(k);
            (current as any)[k] = sig ? sig[0]() : (context.proxy as any)[k];
          }
        }
      }
    }
  }

  // Advance pb before delivery; keep stored base private from subscribers (#88).
  context.pb.value = current;
  if (context.active.size === 0) return;

  const delivered = shallowClone(current) as T;
  context[STORE_SNAP] = { current: delivered, previous };

  try {
    // Always go through trackingCallback so __gen dedupes against signal.write
    // (global-only fast path skipped trackingCallback and double-notified
    // subscribers that read getState/json during subscribe — React/Preact/etc.).
    const notifyOne = (sub: Subscriber<T>, seen: Set<Subscriber<T>>) => {
      if (
        !context.active.has(sub) ||
        context.busy.has(sub) ||
        seen.has(sub)
      ) {
        return;
      }

      if (
        process.env.NODE_ENV !== "production" &&
        activeTestHooks?.filterSubscriberNotification
      ) {
        const hookDecision = activeTestHooks.filterSubscriberNotification(
          sub,
          {
            key: changedKey,
            currentState: delivered,
            previousState: previous,
            isGlobal: context.globals.has(sub),
            deps: context.sd.get(sub),
          },
          {
            isTestSubscriber: () => false,
            getTestDependencies: (s) => {
              const sd = context.sd.get(s);
              return sd ? Array.from(sd) : undefined;
            },
            StoreTestModeEnum: null,
          }
        );
        if (hookDecision.skip) return;
      }

      seen.add(sub);
      const callback = context.cbs.get(sub);
      if (callback) callback();
      else if (typeof sub === "function") sub(delivered, previous);
    };

    const seen = new Set<Subscriber<T>>();
    context.sd.forEach((deps, sub) => {
      if (deps.has(changedKey)) notifyOne(sub, seen);
    });
    context.globals.forEach((sub) => notifyOne(sub, seen));
  } finally {
    context[STORE_SNAP] = null;
  }
};

/** Bulk notify after setState: dep-aware for many keys, one shared snapshot. */
export const notifyAfterBulkWrite = <T extends StoreState>(
  context: SubscriptionContext<T>,
  changedKeys: Set<string>,
  previous: T
): T => {
  const current = getState_impl(context.signals, context.ck, context.proxy);
  context.pb.value = current;
  if (!context.active.size) return current;

  const delivered = shallowClone(current) as T;
  context[STORE_SNAP] = { current: delivered, previous };
  try {
    const seen = new Set<Subscriber<T>>();
    const run = (sub: Subscriber<T>) => {
      if (!context.active.has(sub) || context.busy.has(sub) || seen.has(sub))
        return;
      seen.add(sub);
      const cb = context.cbs.get(sub);
      if (cb) cb();
      else if (typeof sub === "function") sub(delivered, previous);
    };
    context.sd.forEach((deps, sub) => {
      for (const k of changedKeys) {
        if (deps.has(k)) {
          run(sub);
          return;
        }
      }
    });
    context.globals.forEach(run);
  } finally {
    context[STORE_SNAP] = null;
  }
  return delivered;
};
