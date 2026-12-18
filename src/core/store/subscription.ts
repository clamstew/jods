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

  // Re-track deps around `run`. Empty reads that had prior deps (deferred UI
  // paints) keep the previous set so fine-grained filtering survives.
  // Own-store deps live in `sd` (notifySubscribersForProxySet). Cross-store
  // reads register on the other store's signal.subscribers via `._fx` and are
  // cleared here so switching away from that branch stops foreign notifies.
  // Own-store trackers stay off signal.subscribers (`._j`) to avoid double paint.
  const retrack = (run: () => void) => {
    const deps = context.sd.get(subscriber) || new Set<string>();
    context.sd.set(subscriber, deps);
    const prev = deps.size ? [...deps] : null;
    const fx = ((trackingCallback as any)._fx ||
      ((trackingCallback as any)._fx = new Set())) as Set<Set<() => void>>;
    const prevFx = fx.size ? [...fx] : null;
    deps.clear();
    context.globals.delete(subscriber);
    for (const subs of fx) subs.delete(trackingCallback);
    fx.clear();
    setCurrentSubscriber(trackingCallback);
    try {
      run();
    } finally {
      setCurrentSubscriber(null);
    }
    if (!deps.size) {
      if (prev) {
        for (const k of prev) deps.add(k);
        if (prevFx) {
          for (const subs of prevFx) {
            subs.add(trackingCallback);
            fx.add(subs);
          }
        }
      } else context.globals.add(subscriber);
    }
  };

  const trackingCallback = () => {
    if (
      context.busy.has(subscriber) ||
      !context.active.has(subscriber)
    ) {
      return;
    }
    // Self-dedupe only during this store's notify wave (STORE_SNAP set).
    // Cross-store signal writes must not be dropped just because __gen matches
    // the last own-store generation.
    const gen = context[STORE_GEN] ?? 0;
    if (
      context[STORE_SNAP] &&
      (trackingCallback as any).__gen === gen &&
      gen !== 0
    ) {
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
  (trackingCallback as any)._j = 1; // skip signal.subscribers (see signal.read)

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

      const fx = (callback as any)._fx as Set<Set<() => void>> | undefined;
      if (fx) {
        for (const subs of fx) subs.delete(callback);
        fx.clear();
      }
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
