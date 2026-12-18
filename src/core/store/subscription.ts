// This file will contain subscription-related logic from core.ts

import { Subscriber, Unsubscribe, Signal } from "../../types";
import { Store, StoreState } from "./types";
import { debug } from "../../utils/debug";
import { getCurrentSubscriber, setCurrentSubscriber } from "./signal";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";
import { getState_impl } from "./state";
import {
  STORE_GEN,
  STORE_SNAP,
  STORE_NESTED,
  STORE_QUIET,
  STORE_QUIET0,
  isForeignStoreWrite,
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

/** Drop this tracker from every signal/computed set recorded on the last run. */
function detachTracked(callback: () => void): void {
  (callback as any)._fx?.forEach((subs: Set<() => void>) =>
    subs.delete(callback)
  );
  (callback as any)._fx?.clear();
}

/** True when the formal parameter list declares snapshot intent. */
function subscriberWantsSnap(fn: { length: number }): boolean {
  if (fn.length) return true;
  const head = (fn + "").split("=>")[0];
  const match = /\(([^)]*)\)/.exec(head);
  return !!match && (match[1].includes("...") || match[1].includes("="));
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
    if (!context.active.has(subscriber)) {
      return;
    }
    // A write during this run (own or foreign) needs one follow-up so the
    // subscriber can observe the value it just wrote, matching main.
    if (context.busy.has(subscriber)) {
      (trackingCallback as any).__rq = 1;
      return;
    }
    // Self-dedupe when both signal.write and notifySubscribersForProxySet fire.
    // Allow re-entry when a *foreign* store write notifies mid-wave so
    // cross-store readers still see the nested update.
    const gen = context[STORE_GEN] ?? 0;
    if (
      (trackingCallback as any).__gen === gen &&
      gen !== 0 &&
      !isForeignStoreWrite(context)
    ) {
      return;
    }
    (trackingCallback as any).__gen = gen;

    context.busy.add(subscriber);
    try {
      // Prefer the shared notify-wave snapshot (built once). Fall back to a
      // local snapshot only — do not publish to context[STORE_SNAP], or a
      // cross-store batch flush can leak a stale cur into later notifies.
      const snap = context[STORE_SNAP] ?? {
        current: getState_impl(context.signals, context.ck, context.proxy),
        previous: context.pb.value,
      };
      // Re-track deps each delivery so conditional branches pick up newly
      // read keys and drop keys/computeds the subscriber stopped reading.
      const deps = context.sd.get(subscriber);
      if (deps) deps.clear();
      detachTracked(trackingCallback);
      delete (trackingCallback as any)._c;
      const prevSub = getCurrentSubscriber();
      setCurrentSubscriber(trackingCallback);
      try {
        subscriber(snap.current, snap.previous);
      } finally {
        setCurrentSubscriber(prevSub);
      }
      if ((deps?.size || 0) === 0) {
        if (
          !(trackingCallback as any)._c ||
          subscriberWantsSnap(subscriber)
        ) {
          context.globals.add(subscriber);
        } else {
          context.globals.delete(subscriber);
        }
      } else {
        context.globals.delete(subscriber);
      }
    } finally {
      context.busy.delete(subscriber);
      const tc = trackingCallback as any;
      if (tc.__rq && !tc.__rd) {
        tc.__rq = 0;
        tc.__rd = 1;
        tc.__gen = 0;
        try {
          trackingCallback();
        } finally {
          tc.__rd = 0;
        }
      } else tc.__rq = 0;
      tc.__gen = context[STORE_GEN] ?? gen;
    }
  };

  // Tag for cross-store batch flush: close that store's notify wave after delivery.
  (trackingCallback as any).__sc = context;
  context.cbs.set(subscriber, trackingCallback);
  context.cbMap.set(trackingCallback, subscriber);

  if (!options?.skipInitialCall) {
    // Snapshot via signals WITHOUT registering trackingCallback on them.
    // Store subscribers are notified explicitly after writes (so computed
    // markDirty runs first during signal.write). Deps come from getTrap if
    // the subscriber reads the live proxy; getState snapshots stay raw.
    const previous = context.pb.value;
    const current = getState_impl(context.signals, context.ck, context.proxy);
    context[STORE_SNAP] = { current, previous };

    // Pass raw snapshots (structuredClone-safe). Do not wrap in Proxy.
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
    // Empty deps → whole-store (global), except pure computed-only trackers
    // (`._c` + no snapshot-arg form): those notify via markDirty.
    if ((context.sd.get(subscriber)?.size || 0) === 0) {
      if (!(trackingCallback as any)._c || subscriberWantsSnap(subscriber)) {
        context.globals.add(subscriber);
      }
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

      detachTracked(callback);
    }

    context.sd.delete(subscriber);
    context.cbs.delete(subscriber);
  };
};

export const notifySubscribersForProxySet = <T extends StoreState>(
  context: SubscriptionContext<T>,
  changedKey: string,
  currentState: T,
  previousState: T
) => {
  if (
    context[STORE_QUIET] === true ||
    context.active.size === 0
  ) {
    return;
  }

  // Caller should have bumpStoreGen'd; ensure snapshot is present.
  if (!context[STORE_SNAP]) {
    context[STORE_SNAP] = {
      current: currentState,
      previous: previousState,
    };
  }

  const notifiedSubscribers = new Set<Subscriber<T>>();
  let firstError: unknown;

  const notifyOne = (sub: Subscriber<T>) => {
    if (!context.active.has(sub) || notifiedSubscribers.has(sub)) {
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
          currentState,
          previousState,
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

    notifiedSubscribers.add(sub);
    const callback = context.cbs.get(sub);
    try {
      if (callback) {
        // Do not pre-set busy — trackingCallback manages it.
        callback();
      } else if (typeof sub === "function") {
        sub(currentState, previousState);
      }
    } catch (e) {
      if (firstError === undefined) firstError = e;
    }
  };

  context.sd.forEach((deps, sub) => {
    if (deps.has(changedKey)) notifyOne(sub);
  });

  // Nested in-place writes keep the same root object identity, so always
  // deliver to globals; trackingCallback __gen still dedupes repeats.
  context.globals.forEach((sub) => notifyOne(sub));

  context[STORE_SNAP] = null;
  if (firstError !== undefined) throw firstError;
};
