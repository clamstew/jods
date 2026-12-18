// This file will contain subscription-related logic from core.ts

import { Subscriber, Unsubscribe, Signal } from "../../types";
import { Store, StoreState } from "./types";
import { debug } from "../../utils/debug";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
  flushPendingComputedSubscribers,
  queuePendingCallback,
} from "./signal";
import {
  subscriberBag,
  bagCollecting,
  deferBagBusyRelease,
} from "./subscriber-bag";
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
  pm?: Map<string, Set<() => void>>;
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

/** Snapshot-style (arity/rest/default/arguments); bare `() => c()` is not. */
function isSnapshotStyleSubscriber(fn: (...args: any[]) => unknown): boolean {
  return fn.length > 0 || /\.\.\.|arguments|\(\s*\w+\s*=/.test("" + fn);
}

function detachFx(
  callback: () => void,
  fx: Set<Set<() => void>> | undefined
): void {
  if (!fx) return;
  const wrap = ((callback as any).__fw as (() => void) | undefined) || callback;
  for (const subs of fx) {
    subs.delete(wrap);
    subs.delete(callback);
  }
  fx.clear();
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
  const restorePrev = (
    deps: Set<string>,
    prev: string[] | null,
    fx: Set<Set<() => void>>,
    prevFx: Set<() => void>[] | null
  ) => {
    // Foreign-only subscribers have prev=null but prevFx set — must restore
    // foreign regs without promoting to global.
    if (prev || prevFx) {
      if (prev) {
        for (const k of prev) deps.add(k);
      }
      if (prevFx) {
        // Computed fx (`._c`) must re-add the branded tracker (`._j`) so
        // markDirty defers via __pc. `__fw` is only for foreign *signal*
        // sets (own-wave __gen bypass). Putting `__fw` on `._c` makes
        // markDirty sync-call retrack while forEach-ing that set → hang.
        const fw =
          ((trackingCallback as any).__fw as (() => void) | undefined) ||
          trackingCallback;
        for (const subs of prevFx) {
          subs.add((subs as any)._c ? trackingCallback : fw);
          fx.add(subs);
        }
      }
    } else {
      context.globals.add(subscriber);
    }
  };

  const retrack = (run: () => void) => {
    const deps = context.sd.get(subscriber) || new Set<string>();
    context.sd.set(subscriber, deps);
    const prev = deps.size ? [...deps] : null;
    const fx = ((trackingCallback as any)._fx ||
      ((trackingCallback as any)._fx = new Set())) as Set<Set<() => void>>;
    const prevFx = fx.size ? [...fx] : null;
    deps.clear();
    context.globals.delete(subscriber);
    (trackingCallback as any).__g = 0;
    detachFx(trackingCallback, fx);
    // Nest-safe: a subscribe() inside `run` must not clobber the outer tracker.
    const prevSub = getCurrentSubscriber();
    setCurrentSubscriber(trackingCallback);
    try {
      run();
    } catch (err) {
      // Partial or empty read then throw — drop the incomplete new set and
      // restore the previous own + foreign dependency snapshot.
      deps.clear();
      detachFx(trackingCallback, fx);
      restorePrev(deps, prev, fx, prevFx);
      throw err;
    } finally {
      setCurrentSubscriber(prevSub);
    }
    // Unsubscribed during run (self-unsub) — do not revive via restore/global.
    if (!context.active.has(subscriber)) return;
    // getState() → global (unrelated writes), even with computed own deps/fx.
    if ((trackingCallback as any).__g) {
      context.globals.add(subscriber);
      return;
    }
    // Empty own-store deps: become global (or restore prior own deps for
    // deferred UI). Snapshot-style + computed-only fx (`._c`) globalizes so
    // `(cur) => c()` still sees unrelated writes (main). Bare `() => c()`
    // stays on `.__pc` only. Foreign-store fx (no `._c`) must not globalize.
    if (!deps.size) {
      let hasForeign = false;
      let hasComputed = false;
      for (const subs of fx) {
        if ((subs as any)._c) hasComputed = true;
        else {
          hasForeign = true;
          break;
        }
      }
      if (!hasForeign) {
        if (!fx.size) {
          restorePrev(deps, prev, fx, prevFx);
        } else if (prev && prev.length) {
          for (const k of prev) deps.add(k);
        } else if (
          hasComputed &&
          isSnapshotStyleSubscriber(
            subscriber as (...args: any[]) => unknown
          )
        ) {
          context.globals.add(subscriber);
        }
      }
    }
  };

  const trackingCallback = () => {
    if (!context.active.has(subscriber)) {
      return;
    }
    // Nested / cross-store write while this subscriber is mid-notify: queue a
    // follow-up so cascade updates (e.g. a→b while reading both) are not lost.
    if (context.busy.has(subscriber)) {
      (trackingCallback as any).__rq = 1;
      return;
    }
    // Clear shared computed-pending flag so a later flushPending pass does not
    // double-paint when this tracker already ran from a foreign signal.write.
    (trackingCallback as any).__pc = 0;
    // Self-dedupe only during this store's notify wave (STORE_SNAP set).
    // Foreign wrappers set `__fxn` so a cascade write (a→b while reading both)
    // is not dropped just because __gen matches the in-flight own-store gen.
    const gen = context[STORE_GEN] ?? 0;
    if (
      !(trackingCallback as any).__fxn &&
      context[STORE_SNAP] &&
      (trackingCallback as any).__gen === gen &&
      gen !== 0
    ) {
      return;
    }
    (trackingCallback as any).__gen = gen;

    context.busy.add(subscriber);
    // Foreign `._fx` notifies arrive with STORE_SNAP null. Own the snap only
    // then, and clear it in finally — otherwise a leaked snap silently drops
    // later foreign writes and feeds a stale snapshot on the next own write.
    const ownedSnap = !context[STORE_SNAP];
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
      if (ownedSnap) context[STORE_SNAP] = null;
      context.busy.delete(subscriber);
      // Drain nested requeues before covering gens so the follow-up is not
      // `__gen`-deduped against the write that queued it. Cap via __rd.
      if (
        (trackingCallback as any).__rq &&
        context.active.has(subscriber) &&
        ((trackingCallback as any).__rd || 0) < 3
      ) {
        (trackingCallback as any).__rq = 0;
        (trackingCallback as any).__rd =
          ((trackingCallback as any).__rd || 0) + 1;
        const prevSnap = context[STORE_SNAP];
        context[STORE_SNAP] = null;
        try {
          trackingCallback();
        } finally {
          context[STORE_SNAP] = prevSnap;
          (trackingCallback as any).__rd--;
        }
      } else {
        (trackingCallback as any).__rq = 0;
      }
      (trackingCallback as any).__gen = context[STORE_GEN] ?? gen;
    }
  };
  (trackingCallback as any)._j = 1; // skip signal.subscribers (see signal.read)
  // Foreign signals call this wrapper so `__fxn` bypasses own-wave __gen dedupe.
  (trackingCallback as any).__fw = () => {
    (trackingCallback as any).__fxn = 1;
    try {
      trackingCallback();
    } finally {
      (trackingCallback as any).__fxn = 0;
    }
  };
  // Used by runWithSubscriberBag before each bag paint to drop stale deps.
  (trackingCallback as any)._clr = () => {
    const deps = context.sd.get(subscriber);
    if (deps) deps.clear();
    context.globals.delete(subscriber);
    detachFx(
      trackingCallback,
      (trackingCallback as any)._fx as Set<Set<() => void>> | undefined
    );
  };
  (trackingCallback as any)._snap = () => {
    const deps = context.sd.get(subscriber);
    const fx = (trackingCallback as any)._fx as Set<Set<() => void>> | undefined;
    return {
      deps: deps ? [...deps] : [],
      fx: fx ? [...fx] : [],
      global: context.globals.has(subscriber),
    };
  };
  (trackingCallback as any)._restore = (snap: {
    deps: string[];
    fx: Set<() => void>[];
    global: boolean;
  }) => {
    if (!context.active.has(subscriber)) return;
    const deps = context.sd.get(subscriber) || new Set<string>();
    context.sd.set(subscriber, deps);
    deps.clear();
    for (const k of snap.deps) deps.add(k);
    const fx = ((trackingCallback as any)._fx ||
      ((trackingCallback as any)._fx = new Set())) as Set<Set<() => void>>;
    for (const subs of fx) subs.delete(trackingCallback);
    fx.clear();
    for (const subs of snap.fx) {
      subs.add(trackingCallback);
      fx.add(subs);
    }
    if (snap.global) context.globals.add(subscriber);
    else context.globals.delete(subscriber);
  };
  (trackingCallback as any)._hasDeps = () => {
    if (context.globals.has(subscriber)) return true;
    const deps = context.sd.get(subscriber);
    const fx = (trackingCallback as any)._fx as Set<Set<() => void>> | undefined;
    return !!(deps && deps.size) || !!(fx && fx.size);
  };
  (trackingCallback as any)._ensureGlobal = () => {
    if (context.active.has(subscriber)) context.globals.add(subscriber);
  };
  // Union prior snap into whatever the failed paint already recorded.
  (trackingCallback as any)._merge = (snap: {
    deps: string[];
    fx: Set<() => void>[];
    global: boolean;
  }) => {
    if (!context.active.has(subscriber)) return;
    const deps = context.sd.get(subscriber) || new Set<string>();
    context.sd.set(subscriber, deps);
    for (const k of snap.deps) deps.add(k);
    const fx = ((trackingCallback as any)._fx ||
      ((trackingCallback as any)._fx = new Set())) as Set<Set<() => void>>;
    for (const subs of snap.fx) {
      subs.add(trackingCallback);
      fx.add(subs);
    }
    if (snap.global) context.globals.add(subscriber);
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
          const wrap = (callback as any).__fw as (() => void) | undefined;
          if (wrap) signalSubscribers.delete(wrap);
        }
      });

      detachFx(
        callback,
        (callback as any)._fx as Set<Set<() => void>> | undefined
      );
    }

    context.sd.delete(subscriber);
    context.cbs.delete(subscriber);
  };

  // Connect-time bag only (`withSubscriberBag`). Paint-time bags must not
  // hijack plain `store.subscribe()` calls inside `render()`.
  if (subscriberBag && bagCollecting) {
    subscriberBag.push(trackingCallback);
    deferBagBusyRelease(() => context.busy.delete(subscriber));
    return unsubscribe;
  }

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
    } else {
      // No tracking run yet — treat as global so later writes notify.
      context.globals.add(subscriber);
    }
  } catch (err) {
    initialError = err;
  } finally {
    context.busy.delete(subscriber);
  }

  // Nested writes during the initial call queue `__rq` on trackingCallback.
  if (initialError === undefined && (trackingCallback as any).__rq) {
    (trackingCallback as any).__rq = 0;
    trackingCallback();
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
  if (context[STORE_QUIET] === true) {
    return;
  }

  // No local subscribers — still flush cross-store computed trackers flagged
  // during this write (shared pending set).
  if (context.active.size === 0) {
    flushPendingComputedSubscribers();
    return;
  }

  // Caller should have bumpStoreGen'd; ensure snapshot is present.
  if (!context[STORE_SNAP]) {
    context[STORE_SNAP] = {
      current: currentState,
      previous: previousState,
    };
  }

  let firstError: unknown;
  try {
    const notifiedSubscribers = new Set<Subscriber<T>>();

    const notifyOne = (sub: Subscriber<T>, isGlobal: boolean) => {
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
      try {
        if (callback) {
          // Do not pre-set busy — trackingCallback manages it.
          callback();
        } else if (typeof sub === "function") {
          sub(currentState, previousState);
        }
      } catch (e) {
        // Isolate so later subscribers / __pc flush still run; rethrow after.
        if (firstError === undefined) firstError = e;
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

    // Flush store trackers flagged by computed.markDirty (shared pending set) —
    // covers same-store computed-only readers and cross-store subscribers the
    // writing store's cbs map does not own.
    flushPendingComputedSubscribers((callback) => {
      const sub = context.cbMap.get(callback);
      if (sub) notifyOne(sub, false);
      else {
        try {
          callback();
        } catch {
          // Ignore foreign tracker errors
        }
      }
    });
  } finally {
    // Always clear — a throwing subscriber must not leak a stale snapshot.
    context[STORE_SNAP] = null;
  }
  if (firstError !== undefined) throw firstError;
};

/**
 * Queue this store's trackers that depend on `key` (or globals) for the
 * deferred signal flush. Used when another store's `batch()` writes into this
 * store — the outer batch only flushes its own subscription context.
 */
export function queueStoreTrackersForKey<T extends StoreState>(
  context: SubscriptionContext<T>,
  key: string
): void {
  if (context.active.size === 0) return;
  context.sd.forEach((deps, sub) => {
    if (!deps.has(key)) return;
    const cb = context.cbs.get(sub);
    if (cb) queuePendingCallback(cb);
  });
  for (const sub of context.globals) {
    const cb = context.cbs.get(sub);
    if (cb) queuePendingCallback(cb);
  }
}
