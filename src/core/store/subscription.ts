// This file will contain subscription-related logic from core.ts

import { Subscriber, Unsubscribe, Signal } from "../../types";
import { Store, StoreState } from "./types";
import { debug } from "../../utils/debug";
import { setCurrentSubscriber } from "./signal";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";
import { getState_impl } from "./state";
import {
  STORE_GEN,
  STORE_SNAP,
  STORE_NESTED,
  STORE_QUIET,
  STORE_QUIET0,
} from "./store-meta";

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
  [STORE_QUIET0]?: boolean;
  [STORE_SNAP]?: { current: T; previous: T } | null;
  [STORE_GEN]?: number;
  [STORE_NESTED]?: string | true;
}

function snapshotState<T extends StoreState>(
  context: SubscriptionContext<T>
): T {
  return getState_impl(
    context.signals,
    context.ck,
    context.proxy
  );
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
      // Prefer the shared notify-wave snapshot (built once). Fall back to a
      // cheap signal read — never spread the proxy (that re-registered every
      // signal and dominated deep-write cost).
      let snap = context[STORE_SNAP];
      if (!snap) {
        snap = {
          current: snapshotState(context),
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
    // Snapshot via signals WITHOUT registering trackingCallback on them.
    // Store subscribers are notified explicitly after writes (so computed
    // markDirty runs first during signal.write). Deps come from getTrap if
    // the subscriber reads the live proxy; getState snapshots stay raw.
    const previous = context.pb.value;
    const current = snapshotState(context);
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
  changedKey: string | Iterable<string>,
  currentState: T,
  previousState: T
) => {
  if (
    context[STORE_QUIET] === true ||
    context.active.size === 0
  ) {
    return;
  }

  if (!context[STORE_SNAP]) {
    context[STORE_SNAP] = {
      current: currentState,
      previous: previousState,
    };
  }

  const keys = typeof changedKey === "string" ? [changedKey] : [...changedKey];
  const notifiedSubscribers = new Set<Subscriber<T>>();

  const notifyOne = (sub: Subscriber<T>, isGlobal: boolean, key: string) => {
    if (
      !context.active.has(sub) ||
      context.busy.has(sub) ||
      notifiedSubscribers.has(sub)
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
          key,
          currentState,
          previousState,
          isGlobal,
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

    notifiedSubscribers.add(sub);
    const callback = context.cbs.get(sub);
    if (callback) {
      callback();
    } else if (typeof sub === "function") {
      sub(currentState, previousState);
    }
  };

  context.sd.forEach((deps, sub) => {
    for (const key of keys) {
      if (deps.has(key)) {
        notifyOne(sub, false, key);
        break;
      }
    }
  });

  let globalsNeedNotify = false;
  for (const key of keys) {
    if (
      !Object.is(
        currentState[key as keyof T],
        previousState[key as keyof T]
      )
    ) {
      globalsNeedNotify = true;
      break;
    }
  }
  if (globalsNeedNotify) {
    context.globals.forEach((sub) => notifyOne(sub, true, keys[0]));
  }

  context[STORE_SNAP] = null;
};
