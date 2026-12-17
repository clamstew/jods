// This file will contain subscription-related logic from core.ts

import { Subscriber, Unsubscribe, Signal } from "../../types";
import { Store, StoreState } from "./types";
import { debug } from "../../utils/debug";
import { setCurrentSubscriber } from "./signal";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";
import { getState_impl } from "./state";
import { STORE_GEN, STORE_SNAP, STORE_QUIET } from "./store-meta";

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

    setCurrentSubscriber(trackingCallback);
    subscriber(current, previous);
    setCurrentSubscriber(null);
    context[STORE_SNAP] = null;

    debug.log(
      "store",
      `Initial subscriber deps: [${[
        ...(context.sd.get(subscriber) || []),
      ].join(", ")}] `
    );
    if ((context.sd.get(subscriber)?.size || 0) === 0) {
      context.globals.add(subscriber);
    }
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
  const lazy = currentState === undefined;
  let current = currentState as T;
  if (lazy) {
    current =
      context.ck.size > 0
        ? getState_impl(context.signals, context.ck, context.proxy)
        : ({
            ...(previous as object),
            [changedKey]: context.signals.get(changedKey)?.[0](),
          } as T);
  }

  if (context.active.size === 0) {
    if (lazy) context.pb.value = current;
    return;
  }

  context[STORE_SNAP] = { current, previous };

  const notifyOne = (sub: Subscriber<T>, seen?: Set<Subscriber<T>>) => {
    if (
      !context.active.has(sub) ||
      context.busy.has(sub) ||
      (seen && seen.has(sub))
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
          currentState: current,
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

    if (seen) seen.add(sub);
    const callback = context.cbs.get(sub);
    if (callback) callback();
    else if (typeof sub === "function") sub(current, previous);
  };

  // Whole-store-only listeners: skip sd scan + dedupe Set (#88).
  if (context.globals.size === context.active.size) {
    context.globals.forEach((sub) => notifyOne(sub));
  } else {
    const seen = new Set<Subscriber<T>>();
    context.sd.forEach((deps, sub) => {
      if (deps.has(changedKey)) notifyOne(sub, seen);
    });
    context.globals.forEach((sub) => notifyOne(sub, seen));
  }

  if (lazy) context.pb.value = current;
  context[STORE_SNAP] = null;
};
