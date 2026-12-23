// This file will contain subscription-related logic from core.ts

import { Subscriber, Unsubscribe, Signal } from "../../types";
import { Store, StoreState } from "./types";
import { debug } from "../../utils/debug";
import {
  callReaders,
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
  ks?: Signal<any>; // ks: keysSignal, written when a root key comes or goes
  proxy: T & Store<T>;
  pb: { value: T }; // pb: previousStateContainer
  pe?: T; // pe: previous evaluated snapshot
  bd?: () => void; // bd: batchDetach, copies pb before the first nested write
  po?: T; // po: previous state object no subscriber has seen
  vw?: number; // vw: active subscribers that take (state, previous)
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

/**
 * True when nobody will look at the (state, previous) arguments, so writes can
 * skip building them. Stores with computed() keys always build them: that is
 * also what evaluates those keys on each write.
 */
const isUnseen = (context: SubscriptionContext<any>): boolean =>
  !context.vw && !context.ck.size;

/** Evaluate computed keys once per notify wave and reuse the last snap as prev. */
function evaluatedWaveSnap<T extends StoreState>(
  context: SubscriptionContext<T>,
  current: T,
  previous: T,
  useCachedPrev: boolean,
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
  return !!fn.length || /^[^(]*\([^)]*(\.\.\.|=)/.test("" + fn);
}

/** Could `fn` look at the state it is called with? When unsure, yes. */
const takesState = (fn: (...args: any[]) => unknown): boolean =>
  isSnapshotStyleSubscriber(fn) || /arguments|native code/.test("" + fn);

/** Remove this tracker (or its foreign wrapper) from a signal subscriber set. */
function detachFx(
  callback: () => void,
  fx: Set<Set<() => void>> | undefined,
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
  options?: { skipInitialCall?: boolean },
): Unsubscribe => {
  const looks = takesState(subscriber as any);
  if (looks && !context.active.has(subscriber)) {
    // Added during a wave that skipped building its state: build it now.
    const wave = context[STORE_SNAP];
    if (wave && isUnseen(context))
      wave.current = getState_impl(context.signals, context.ck, context.proxy);
    context.vw = (context.vw || 0) + 1;
    context.po = undefined;
  }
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
    prev: Set<string>,
    fx: Set<Set<() => void>> | undefined,
    prevFx: Set<() => void>[] | null,
  ) => {
    // Foreign-only subscribers have no prev deps but prevFx set — must restore
    // foreign regs without promoting to global.
    if (!prev.size && !prevFx) context.globals.add(subscriber);
    for (const k of prev) deps.add(k);
    for (const subs of prevFx || []) {
      subs.add(
        (subs as any)._c ? trackingCallback : (trackingCallback as any).__fw,
      ); // _c: computed subscriber-set tag; __fw: foreign wrapper
      fx!.add(subs);
    }
  };

  const retrack = (current: T, previous: T) => {
    const tc = trackingCallback as any; // tc: trackingCallback
    const prev = context.sd.get(subscriber) || new Set<string>();
    const deps = (tc.dp = new Set<string>()); // dp: live dependency set
    context.sd.set(subscriber, deps);
    const prevFx = tc._fx?.size ? ([...tc._fx] as Set<() => void>[]) : null; // _fx: foreign subscription sets
    context.globals.delete(subscriber);
    tc.__g = 0; // __g: global dependency flag
    if (prevFx) detachFx(trackingCallback, tc._fx);
    // Nest-safe: a subscribe() inside `run` must not clobber the outer tracker.
    const prevSub = getCurrentSubscriber();
    setCurrentSubscriber(trackingCallback);
    try {
      subscriber(current, previous);
    } catch (err) {
      // Partial or empty read then throw — drop the incomplete new set and
      // restore the previous own + foreign dependency snapshot.
      deps.clear();
      detachFx(trackingCallback, tc._fx);
      restorePrev(deps, prev, tc._fx, prevFx);
      throw err;
    } finally {
      setCurrentSubscriber(prevSub);
    }
    // Unsubscribed during run (self-unsub) — do not revive via restore/global.
    if (!context.active.has(subscriber)) return;
    // getState() → global (unrelated writes), even with computed own deps/fx.
    if (tc.__g) {
      // __g: global dependency flag
      context.globals.add(subscriber);
      return;
    }
    // Empty own-store deps: become global (or restore prior own deps for
    // deferred UI). Snapshot-style + computed-only fx (`._c`) globalizes so
    // `(cur) => c()` still sees unrelated writes (main). Bare `() => c()`
    // stays on `.__pc` only. Foreign-store fx (no `._c`) must not globalize.
    if (!deps.size) {
      const fx = tc._fx as Set<Set<() => void>> | undefined;
      let hasForeign = 0;
      if (fx) for (const subs of fx) if (!(subs as any)._c) hasForeign = 1; // _c: computed subscriber-set tag
      if (!hasForeign) {
        if (!fx?.size) restorePrev(deps, prev, fx, prevFx);
        else if (prev.size) for (const k of prev) deps.add(k);
        else if (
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
    if (!tc.__fxn && context[STORE_SNAP] && tc.__gen === gen && gen !== 0)
      return; // __fxn: inside foreign wrapper; __gen: notify generation
    tc.__gen = gen; // __gen: notify generation

    context.busy.add(subscriber);
    const ownedSnap = !context[STORE_SNAP];
    try {
      let snap = context[STORE_SNAP];
      if (!snap) {
        const previous = context.pb.value;
        snap = context[STORE_SNAP] = {
          current: isUnseen(context)
            ? previous
            : getState_impl(context.signals, context.ck, context.proxy),
          previous,
        };
      }
      snap = evaluatedWaveSnap(context, snap.current, snap.previous, true);
      retrack(snap.current, snap.previous);
    } finally {
      if (ownedSnap) context[STORE_SNAP] = null;
      context.busy.delete(subscriber);
      if (tc.__rq && context.active.has(subscriber) && !tc.__rd) {
        // __rq: requeue during busy subscribe; __rd: requeue depth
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
  (trackingCallback as any).k = context; // k: subscriptionContext
  (trackingCallback as any)._j = 1; // _j: jods store tracker; skip signal.subscribers (see signal.read)
  // Foreign signals call this wrapper so `__fxn` bypasses own-wave __gen dedupe.
  (trackingCallback as any).__fw = () => {
    // __fw: foreign wrapper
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
    if (context.active.delete(subscriber) && looks) context.vw!--;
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
        (callback as any)._fx as Set<Set<() => void>> | undefined,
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
  if ((options as any)?.j) {
    // j: jods subscriber marker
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
        retrack(snap.current, snap.previous);
      } finally {
        context[STORE_SNAP] = null;
      }

      debug.log(
        "store",
        `Initial subscriber deps: [${[
          ...(context.sd.get(subscriber) || []),
        ].join(", ")}] `,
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
  held?: Set<() => void>, // held: other readers, from holdReaders()
) => {
  // Every subscriber runs. The first error is thrown after that.
  let firstError = callReaders(held);
  if (!context[STORE_QUIET]) {
    const previous = context.pb.value;
    const read = context.signals.get(changedKey)?.[0] as any;
    const unseen = isUnseen(context);
    let current: T;
    // `po` marks a base that no subscriber has seen, so it can be updated in
    // place. Otherwise every write would copy every root key.
    const value = read?.();
    if (unseen && context.po === previous)
      (current = previous as any)[changedKey] = value;
    else current = { ...(previous as object), [changedKey]: value } as T;
    if (read?.__del) delete (current as any)[changedKey]; // __del: deleted tombstone
    for (const k of context.ck)
      if (!(k in current)) {
        const sig = context.signals.get(k);
        (current as any)[k] = sig ? sig[0]() : (context.proxy as any)[k];
      }

    // Advance pb before delivery; keep stored base private from subscribers (#88).
    context.pb.value = current;

    // No local subscribers — still flush cross-store computed trackers flagged
    // during this write (shared pending set).
    if (unseen) context.po = current;
    if (!context.active.size) {
      const error = flushPendingComputedSubscribers();
      firstError ??= error;
    }
    else {
      const delivered = unseen ? current : ({ ...(current as object) } as T);

      // Also when a subscriber wrote in the middle of another wave: these runs
      // get the state after that write.
      context[STORE_SNAP] = { current: delivered, previous };

      try {
        // The first subscriber needs no Set: most waves only have one.
        let first: Subscriber<T> | undefined;
        let notified: Set<Subscriber<T>> | undefined;
        const notifyOne = (sub: Subscriber<T>) => {
          if (sub === first || notified?.has(sub) || !context.active.has(sub))
            return;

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
              },
            );
            if (hookDecision.skip) return;
          }

          if (first) (notified ||= new Set()).add(sub);
          else first = sub;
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

        const error = flushPendingComputedSubscribers((callback) => {
          const sub = context.cbMap.get(callback);
          if (sub) notifyOne(sub);
          else callback();
        });
        firstError ??= error;
      } finally {
        context[STORE_SNAP] = null;
      }
    }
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
  key: string,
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
