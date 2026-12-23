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
import { subscriberBag, installBag } from "./subscriber-bag";
import { activeTestHooks } from "../../utils/core/store.test-hook-harness";
import { getState_impl, snapshotForSubscriber } from "./state";
import { pruneIdleTombstones } from "./traps/helpers";
import {
  STORE_GEN,
  STORE_SNAP,
  STORE_NESTED,
  STORE_QUIET,
  STORE_QUIET0,
} from "./store-meta";

export interface SubscriptionContext<T extends StoreState> {
  signals: Map<string, Signal<any>>;
  ck: Set<string>; // ck: definedComputedKeys
  proxy: T & Store<T>;
  pb: { value: T }; // pb: previousStateContainer
  pe?: T; // pe: previous evaluated snapshot
  bd?: () => void; // bd: batchDetach, copies pb before the first nested write
  sd: Map<Subscriber<T>, Set<string>>; // sd: subscriberDeps
  globals: Set<Subscriber<T>>; // globals: allSubscribers
  busy: Set<Subscriber<T>>; // busy: trackingInProgress
  cbs: Map<Subscriber<T>, () => void>; // cbs: subscriberCallbacks
  cbMap: Map<() => void, Subscriber<T>>; // cbMap: callbackToSubscriber
  active: Set<Subscriber<T>>; // active: activeSubscriptions
  [STORE_QUIET]?: boolean;
  [STORE_QUIET0]?: boolean;
  [STORE_SNAP]?: { current: T; previous: T } | null;
  [STORE_GEN]?: number;
  [STORE_NESTED]?: string | true;
}

/** Evaluate computed keys once per notify wave and reuse the last snap as prev. */
function evaluatedWaveSnap<T extends StoreState>(
  context: SubscriptionContext<T>,
  current: T,
  previous: T,
  useCachedPrev: boolean
): { current: T; previous: T } {
  const snap = context[STORE_SNAP] as
    | { current: T; previous: T; e?: number }
    | null
    | undefined;
  if (snap?.e) return snap;
  const needsEval = context.ck.size > 0; // ck: definedComputedKeys
  let nextCurrent = current;
  let nextPrevious = previous;
  if (needsEval) {
    nextCurrent = snapshotForSubscriber(current, context.proxy, context.ck);
    nextPrevious =
      useCachedPrev && context.pe
        ? context.pe
        : snapshotForSubscriber(previous, context.proxy, context.ck);
  }
  const next = {
    current: nextCurrent,
    previous: nextPrevious,
    e: 1, // e: evaluated computed keys
  };
  context.pe = next.current;
  context[STORE_SNAP] = next;
  return next;
}

/** Snapshot intent comes only from the formal parameter list. */
function isSnapshotStyleSubscriber(fn: (...args: any[]) => unknown): boolean {
  return !!fn.length || /^[^(]*\([^)]*(?:\.\.\.|=)/.test("" + fn);
}

/** Remove this tracker (or its foreign wrapper) from a signal subscriber set. */
function detachFx(
  callback: () => void,
  fx: Set<Set<() => void>> | undefined
): void {
  if (!fx) return;
  const wrap = ((callback as any).__fw as (() => void) | undefined) || callback; // __fw: foreign wrapper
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
  if (!context.sd.has(subscriber)) context.sd.set(subscriber, new Set());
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
      if (prev) for (const k of prev) deps.add(k);
      if (prevFx) {
        const fw = (trackingCallback as any).__fw || trackingCallback; // fw: foreign wrapper
        for (const subs of prevFx) {
          subs.add((subs as any)._c ? trackingCallback : fw); // _c: computed subscriber-set tag
          fx.add(subs);
        }
      }
    } else context.globals.add(subscriber);
  };

  const retrack = (run: () => void) => {
    const deps = context.sd.get(subscriber) || new Set<string>();
    context.sd.set(subscriber, deps);
    const prev = deps.size ? [...deps] : null;
    const fx = (((trackingCallback as any)._fx ||= new Set()) as Set<
      Set<() => void>
    >); // fx/_fx: foreign subscription sets
    const prevFx = fx.size ? [...fx] : null;
    deps.clear();
    context.globals.delete(subscriber);
    (trackingCallback as any).__g = 0; // __g: global dependency flag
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
    if ((trackingCallback as any).__g) { // __g: global dependency flag
      context.globals.add(subscriber);
      return;
    }
    // Empty own-store deps: become global (or restore prior own deps for
    // deferred UI). Snapshot-style + computed-only fx (`._c`) globalizes so
    // `(cur) => c()` still sees unrelated writes (main). Bare `() => c()`
    // stays on `.__pc` only. Foreign-store fx (no `._c`) must not globalize.
    if (!deps.size) {
      let hasForeign = 0;
      let hasComputed = 0;
      for (const subs of fx) {
        if ((subs as any)._c) hasComputed = 1; // _c: computed subscriber-set tag
        else {
          hasForeign = 1;
          break;
        }
      }
      if (!hasForeign) {
        if (!fx.size) restorePrev(deps, prev, fx, prevFx);
        else if (prev?.length) for (const k of prev) deps.add(k);
        else if (
          hasComputed &&
          isSnapshotStyleSubscriber(subscriber as (...args: any[]) => unknown)
        )
          context.globals.add(subscriber);
      }
    }
  };

  const trackingCallback = () => {
    const tc = trackingCallback as any; // tc: trackingCallback
    if (!context.active.has(subscriber)) return;
    if (context.busy.has(subscriber)) {
      tc.__rq = 1; // __rq: requeue during busy subscribe
      return;
    }
    tc.__pc = 0; // __pc: pending computed store tracker
    const gen = context[STORE_GEN] ?? 0;
    if (!tc.__fxn && context[STORE_SNAP] && tc.__gen === gen && gen !== 0) return; // __fxn: inside foreign wrapper; __gen: notify generation
    tc.__gen = gen; // __gen: notify generation

    context.busy.add(subscriber);
    const ownedSnap = !context[STORE_SNAP];
    try {
      let snap = context[STORE_SNAP];
      if (!snap) {
        snap = {
          current: getState_impl(context.signals, context.ck, context.proxy),
          previous: context.pb.value,
        };
        context[STORE_SNAP] = snap;
      }
      snap = evaluatedWaveSnap(context, snap.current, snap.previous, true);
      retrack(() => {
        subscriber(snap!.current, snap!.previous);
      });
    } finally {
      if (ownedSnap) context[STORE_SNAP] = null;
      context.busy.delete(subscriber);
      if (tc.__rq && context.active.has(subscriber) && !tc.__rd) { // __rq: requeue during busy subscribe; __rd: requeue depth
        tc.__rq = 0; // __rq: requeue during busy subscribe
        tc.__rd = (tc.__rd || 0) + 1; // __rd: requeue depth
        const prevSnap = context[STORE_SNAP];
        context[STORE_SNAP] = null;
        try {
          trackingCallback();
        } finally {
          context[STORE_SNAP] = prevSnap;
          tc.__rd--; // __rd: requeue depth
        }
      } else tc.__rq = 0; // __rq: requeue during busy subscribe
      tc.__gen = context[STORE_GEN] ?? gen; // __gen: notify generation
    }
  };
  (trackingCallback as any)._j = 1; // _j: jods store tracker; skip signal.subscribers (see signal.read)
  // Foreign signals call this wrapper so `__fxn` bypasses own-wave __gen dedupe.
  (trackingCallback as any).__fw = () => { // __fw: foreign wrapper
    (trackingCallback as any).__fxn = 1; // __fxn: inside foreign wrapper
    try {
      trackingCallback();
    } finally {
      (trackingCallback as any).__fxn = 0; // __fxn: inside foreign wrapper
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

      for (const signal of context.signals.values()) {
        const signalSubscribers = (signal[0] as any).subscribers;
        if (!signalSubscribers) continue;
        signalSubscribers.delete(callback);
        signalSubscribers.delete((callback as any).__fw); // __fw: foreign wrapper
      }

      // _fx: foreign subscription sets
      detachFx(
        callback,
        (callback as any)._fx as Set<Set<() => void>> | undefined
      );
    }

    context.sd.delete(subscriber);
    context.cbs.delete(subscriber);
    pruneIdleTombstones(context.signals, context.sd); // sd: subscriberDeps
  };

  // Connect-time bag only. `JodsElement` marks its own `subscribe()` call;
  // nested `subscribe()` calls without that mark run normally.
  // Paint-time `render()` does not pass the mark, so plain `store.subscribe()`
  // calls there are not collected.
  if ((options as any)?.j) { // j: jods subscriber marker
    installBag(trackingCallback, context, subscriber, detachFx);
    context.globals.add(subscriber);
    subscriberBag.push(trackingCallback);
    subscriberBag.r.push(() => context.busy.delete(subscriber));
    return unsubscribe;
  }

  let initialError: unknown;
  try {
    if (!options?.skipInitialCall) {
      // Snapshot via signals WITHOUT registering trackingCallback on them.
      // Store subscribers are notified explicitly after writes (so computed
      // markDirty runs first during signal.write). Deps come from getTrap if
      // the subscriber reads the live proxy. Delivered snaps evaluate computed()
      // keys; getState() itself stays raw.
      const previous = context.pb.value;
      const current = getState_impl(context.signals, context.ck, context.proxy);
      const snap = evaluatedWaveSnap(context, current, previous, false);

      try {
        retrack(() => {
          subscriber(snap.current, snap.previous);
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
      // Still freeze the subscribe-time snap so the first prev is stable.
      const initial = getState_impl(context.signals, context.ck, context.proxy);
      context.pe = context.ck.size
        ? snapshotForSubscriber(initial, context.proxy, context.ck)
        : initial;
      context.globals.add(subscriber);
    }
  } catch (err) {
    initialError = err;
  } finally {
    context.busy.delete(subscriber);
  }

  // A write during the initial subscribe call does not re-enter, matching main.
  (trackingCallback as any).__rq = 0; // __rq: requeue during busy subscribe

  if (initialError !== undefined) {
    unsubscribe();
    throw initialError;
  }

  return unsubscribe;
};

export const notifySubscribersForProxySet = <T extends StoreState>(
  context: SubscriptionContext<T>,
  changedKey: string,
  currentState?: T,
  previousState?: T
) => {
  if (context[STORE_QUIET]) return;

  const previous = previousState ?? context.pb.value;
  const read = context.signals.get(changedKey)?.[0] as any;
  let current = currentState as T;
  if (currentState === undefined) {
    current = {
      ...(previous as object),
      [changedKey]: read?.(),
    } as T;
    if (read?.__del) delete (current as any)[changedKey]; // __del: deleted tombstone
    for (const k of context.ck)
      if (!(k in current)) {
        const sig = context.signals.get(k);
        (current as any)[k] = sig ? sig[0]() : (context.proxy as any)[k];
      }
  }

  // Advance pb before delivery; keep stored base private from subscribers (#88).
  context.pb.value = current;

  // No local subscribers — still flush cross-store computed trackers flagged
  // during this write (shared pending set).
  if (!context.active.size) {
    flushPendingComputedSubscribers();
    return;
  }

  const delivered = { ...(current as object) } as T;

  if (!context[STORE_SNAP]) {
    context[STORE_SNAP] = { current: delivered, previous };
  }

  let firstError: unknown;
  try {
    const notified = new Set<Subscriber<T>>();
    const notifyOne = (sub: Subscriber<T>) => {
      if (!context.active.has(sub) || notified.has(sub)) return;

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

      notified.add(sub);
      const callback = context.cbs.get(sub);
      try {
        if (callback) callback();
        else if (typeof sub === "function") sub(delivered, previous);
      } catch (e) {
        firstError ??= e;
      }
    };

    context.sd.forEach((deps, sub) => {
      if (deps.has(changedKey)) notifyOne(sub);
    });
    context.globals.forEach(notifyOne);

    flushPendingComputedSubscribers((callback) => {
      const sub = context.cbMap.get(callback);
      if (sub) notifyOne(sub);
      else {
        try {
          callback();
        } catch {}
      }
    });
  } finally {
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
  if (!context.active.size) return;
  const queue = (sub: Subscriber<T>) => {
    const cb = context.cbs.get(sub);
    if (cb) queuePendingCallback(cb, context);
  };
  context.sd.forEach((deps, sub) => {
    if (deps.has(key)) queue(sub);
  });
  context.globals.forEach(queue);
}
