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

  // Toggle trackingCallback membership on root signals for the given keys.
  const rootSubs = (keys: Iterable<string>, add: boolean) => {
    for (const key of keys) {
      const subs = (context.signals.get(key)?.[0] as any)?.subscribers as
        | Set<() => void>
        | undefined;
      if (!subs) continue;
      if (add) {
        subs.add(trackingCallback);
      } else {
        subs.delete(trackingCallback);
      }
    }
  };

  // Re-track deps around `run`. If it reads nothing but had prior deps (deferred
  // UI paints that only read later), keep the previous set.
  const retrack = (run: () => void) => {
    const deps = context.sd.get(subscriber) || new Set<string>();
    context.sd.set(subscriber, deps);
    const prev = deps.size ? [...deps] : null;
    rootSubs(deps, false);
    deps.clear();
    context.globals.delete(subscriber);
    setCurrentSubscriber(trackingCallback);
    try {
      run();
    } finally {
      setCurrentSubscriber(null);
    }
    if (deps.size === 0 && prev) {
      for (const k of prev) deps.add(k);
      rootSubs(deps, true);
    } else if (deps.size === 0) {
      context.globals.add(subscriber);
    }
  };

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
      retrack(() => {
        subscriber(snap!.current, snap!.previous);
      });
    } finally {
      // Nested writes during the subscriber (e.g. render assigning store
      // fields) bump STORE_GEN; cover those gens so the trailing
      // notifySubscribersForProxySet of the outer write is `__gen`-deduped.
      (trackingCallback as any).__gen = context[STORE_GEN] ?? gen;
      context.busy.delete(subscriber);
    }
  };

  context.cbs.set(subscriber, trackingCallback);
  context.cbMap.set(trackingCallback, subscriber);

  const unsubscribe: Unsubscribe = () => {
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

  let initialError: unknown;
  try {
    if (!options?.skipInitialCall) {
      // Snapshot via signals WITHOUT registering trackingCallback on them.
      // Store subscribers are notified explicitly after writes (so computed
      // markDirty runs first during signal.write). Deps come from getTrap if
      // the subscriber reads the live proxy; getState snapshots stay raw.
      const previous = context.pb.value;
      const current = snapshotState(context);
      context[STORE_SNAP] = { current, previous };

      try {
        retrack(() => {
          subscriber(current, previous);
        });
      } finally {
        context[STORE_SNAP] = null;
      }

      debug.log(
        "store",
        `Initial subscriber deps: [${[
          ...(context.sd.get(subscriber) || []),
        ].join(", ")}] `
      );
    }
  } catch (err) {
    initialError = err;
  } finally {
    context.busy.delete(subscriber);
  }

  if (initialError !== undefined) {
    unsubscribe();
    throw initialError;
  }

  return unsubscribe;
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

  const notifyOne = (sub: Subscriber<T>, isGlobal: boolean) => {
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
          key: changedKey,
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
      // Do not pre-set busy — trackingCallback manages it.
      callback();
    } else if (typeof sub === "function") {
      sub(currentState, previousState);
    }
  };

  context.sd.forEach((deps, sub) => {
    if (deps.has(changedKey)) notifyOne(sub, false);
  });

  if (
    !Object.is(
      currentState[changedKey as keyof T],
      previousState[changedKey as keyof T]
    )
  ) {
    context.globals.forEach((sub) => notifyOne(sub, true));
  }

  context[STORE_SNAP] = null;
};
