// This file will contain subscription-related logic from core.ts

import { Subscriber, Unsubscribe, Signal } from "../../types";
import { Store, StoreState } from "./types";
import { debug } from "../../utils/debug";
import { setCurrentSubscriber } from "./signal";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";
import { getState_impl } from "./state";

export interface SubscriptionContext<T extends StoreState> {
  signals: Map<string, Signal<any>>;
  definedComputedKeys: Set<string>;
  storeProxy: T & Store<T>;
  previousStateContainer: { value: T };
  subscriberDeps: Map<Subscriber<T>, Set<string>>;
  allSubscribers: Set<Subscriber<T>>;
  trackingInProgress: Set<Subscriber<T>>;
  subscriberCallbacks: Map<Subscriber<T>, () => void>;
  callbackToSubscriber: Map<() => void, Subscriber<T>>;
  activeSubscriptions: Set<Subscriber<T>>;
  suppressNotifications?: boolean;
  originalSuppressNotifications?: boolean;
  /** One shared (current, previous) pair per notify wave — avoids per-subscriber copies. */
  notificationSnapshot?: { current: T; previous: T } | null;
  /** Bumped once per notify wave so trackingCallback self-dedupes. */
  notifyGeneration?: number;
}

function snapshotState<T extends StoreState>(
  context: SubscriptionContext<T>
): T {
  return getState_impl(
    context.signals,
    context.definedComputedKeys,
    context.storeProxy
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
  context.activeSubscriptions.add(subscriber);
  if (!context.subscriberDeps.has(subscriber)) {
    context.subscriberDeps.set(subscriber, new Set());
  }
  context.trackingInProgress.add(subscriber);

  const trackingCallback = () => {
    if (
      context.trackingInProgress.has(subscriber) ||
      !context.activeSubscriptions.has(subscriber)
    ) {
      return;
    }
    // Self-dedupe when both signal.write and notifySubscribersForProxySet fire.
    const gen = context.notifyGeneration ?? 0;
    if ((trackingCallback as any).__gen === gen && gen !== 0) {
      return;
    }
    (trackingCallback as any).__gen = gen;

    context.trackingInProgress.add(subscriber);
    try {
      // Prefer the shared notify-wave snapshot (built once). Fall back to a
      // cheap signal read — never spread the proxy (that re-registered every
      // signal and dominated deep-write cost).
      let snap = context.notificationSnapshot;
      if (!snap) {
        snap = {
          current: snapshotState(context),
          previous: context.previousStateContainer.value,
        };
        context.notificationSnapshot = snap;
      }
      subscriber(snap.current, snap.previous);
    } finally {
      context.trackingInProgress.delete(subscriber);
    }
  };

  context.subscriberCallbacks.set(subscriber, trackingCallback);
  context.callbackToSubscriber.set(trackingCallback, subscriber);

  if (!options?.skipInitialCall) {
    // Snapshot via signals WITHOUT registering trackingCallback on them.
    // Store subscribers are notified explicitly after writes (so computed
    // markDirty runs first during signal.write). Deps come from getTrap if
    // the subscriber reads the live proxy; getState snapshots stay raw.
    const previous = context.previousStateContainer.value;
    const current = snapshotState(context);
    context.notificationSnapshot = { current, previous };

    setCurrentSubscriber(trackingCallback);
    subscriber(current, previous);
    setCurrentSubscriber(null);
    context.notificationSnapshot = null;

    debug.log(
      "store",
      `Initial subscriber deps: [${[
        ...(context.subscriberDeps.get(subscriber) || []),
      ].join(", ")}] `
    );
    if ((context.subscriberDeps.get(subscriber)?.size || 0) === 0) {
      context.allSubscribers.add(subscriber);
    }
  }
  context.trackingInProgress.delete(subscriber);

  return () => {
    debug.log("store", "Unsubscribing subscriber");
    context.activeSubscriptions.delete(subscriber);
    context.allSubscribers.delete(subscriber);

    const callback = context.subscriberCallbacks.get(subscriber);
    if (callback) {
      context.callbackToSubscriber.delete(callback);

      context.signals.forEach((signal) => {
        const signalSubscribers = (signal[0] as any).subscribers as
          | Set<() => void>
          | undefined;
        if (signalSubscribers) {
          signalSubscribers.delete(callback);
        }
      });
    }

    context.subscriberDeps.delete(subscriber);
    context.subscriberCallbacks.delete(subscriber);
  };
};

export const notifySubscribersForProxySet = <T extends StoreState>(
  context: SubscriptionContext<T>,
  changedKey: string,
  currentState: T,
  previousState: T
) => {
  if (context.suppressNotifications === true) {
    debug.log("store", `Suppressing notifications for ${changedKey} change`);
    return;
  }

  if (context.activeSubscriptions.size === 0) {
    return;
  }

  // Caller may already have bumped notifyGeneration / set the snapshot
  // (e.g. setTrap before signal.write). Ensure snapshot is present.
  if (!context.notificationSnapshot) {
    context.notifyGeneration = (context.notifyGeneration ?? 0) + 1;
    context.notificationSnapshot = {
      current: currentState,
      previous: previousState,
    };
  }

  const notifiedSubscribers = new Set<Subscriber<T>>();

  const notifyOne = (sub: Subscriber<T>, isGlobal: boolean) => {
    if (
      !context.activeSubscriptions.has(sub) ||
      context.trackingInProgress.has(sub) ||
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
          key: changedKey,
          currentState,
          previousState,
          isGlobal,
          deps: context.subscriberDeps.get(sub),
        },
        {
          isTestSubscriber: () => false,
          getTestDependencies: (s) => {
            const subDeps = context.subscriberDeps.get(s);
            return subDeps ? Array.from(subDeps) : undefined;
          },
          StoreTestModeEnum: null,
        }
      );
      if (hookDecision.skip) return;
    }

    notifiedSubscribers.add(sub);
    const callback = context.subscriberCallbacks.get(sub);
    if (callback) {
      // Do not pre-set trackingInProgress — trackingCallback manages it.
      callback();
    } else if (typeof sub === "function") {
      sub(currentState, previousState);
    }
  };

  context.subscriberDeps.forEach((deps, sub) => {
    if (deps.has(changedKey)) notifyOne(sub, false);
  });

  if (
    !Object.is(
      currentState[changedKey as keyof T],
      previousState[changedKey as keyof T]
    )
  ) {
    context.allSubscribers.forEach((sub) => notifyOne(sub, true));
  }

  context.notificationSnapshot = null;
};

/**
 * Notify store.subscribe listeners after a nested mutation (no parent cloning).
 * Builds one shared snapshot and delivers it to root-key + global subscribers.
 */
export const notifyNestedWriteSubscribers = <T extends StoreState>(
  context: SubscriptionContext<T>,
  rootKey: string,
  skipCallbacks?: Set<() => void>
): void => {
  if (
    context.suppressNotifications === true ||
    context.activeSubscriptions.size === 0
  ) {
    return;
  }

  context.notifyGeneration = (context.notifyGeneration ?? 0) + 1;
  const previous = context.previousStateContainer.value;
  // Pass the live proxy — no getState_impl allocation. Subscribers that need a
  // plain snapshot can call getState(); noops (bench) pay almost nothing.
  const current = context.storeProxy;
  context.notificationSnapshot = { current, previous };

  const notified = new Set<Subscriber<T>>();

  const run = (sub: Subscriber<T>) => {
    if (
      notified.has(sub) ||
      !context.activeSubscriptions.has(sub) ||
      context.trackingInProgress.has(sub)
    ) {
      return;
    }
    const callback = context.subscriberCallbacks.get(sub);
    if (callback && skipCallbacks?.has(callback)) {
      notified.add(sub);
      return;
    }
    notified.add(sub);
    // Direct deliver — avoids trackingCallback bookkeeping on the hot path.
    context.trackingInProgress.add(sub);
    try {
      sub(current, previous);
    } finally {
      context.trackingInProgress.delete(sub);
    }
  };

  context.subscriberDeps.forEach((deps, sub) => {
    if (deps.has(rootKey)) run(sub);
  });
  for (const sub of context.allSubscribers) {
    run(sub);
  }

  // Nested writes don't change top-level identities; keep previous as-is.
  context.notificationSnapshot = null;
};
