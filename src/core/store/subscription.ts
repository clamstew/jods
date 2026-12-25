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
import { getState_impl, snapshotForSubscriber } from "./state";
import { pruneIdleTombstones } from "./traps/helpers";
import {
  STORE_GEN,
  STORE_SNAP,
  STORE_NESTED,
  STORE_QUIET,
  STORE_QUIET0,
} from "./store-meta";

/** What the subscribers of one change are given. */
interface Wave<T> {
  current: T;
  previous: T;
  o?: Wave<T>; // o: outer wave, when a subscriber made this change
  g: number; // g: generation it started at
  e?: number; // e: computed keys are evaluated
}

/** One for each function: subscribed again, it is still the same one. */
interface State {
  on?: number; // on: subscribed
  z?: number; // z: running
  w?: unknown; // w: last wave it was called in
  a?: number; // a: others change its set in `sd` too, so it gets a new one each time
}

export interface SubscriptionContext<T extends StoreState> {
  signals: Map<string, Signal<any>>;
  ck: Set<string>; // ck: definedComputedKeys
  ks?: Signal<any>; // ks: keysSignal, written when a root key comes or goes
  proxy: T & Store<T>;
  /** The proxy that a nested object has already. Set by createProxyHandler(). */
  seenProxy?: (value: object, key: string) => any;
  /** A nested object's proxy, made when it has none. Set by createProxyHandler(). */
  makeReactive?: (value: any, notifyParent?: () => void, key?: string) => any;
  pb: { value: T }; // pb: previousStateContainer
  pe?: T; // pe: previous evaluated snapshot
  ow?: typeof openWave; // ow: for jods/batch, which cannot import it for free
  po?: T; // po: previous state object no subscriber has seen
  vw?: number; // vw: active subscribers that take (state, previous)
  /** bq: batchQueues, while a batch is open: p, c as in signal.ts. */
  bq?: {
    p: Set<() => void>;
    c: Set<() => void>;
    /**
     * u: undo, ends keepState(). Set only while a batch of this store is open,
     * so it also says that one is: jods/persist/local opens `bq` without a batch.
     */
    u?: () => boolean;
    /**
     * r: record a write to a settable computed, for the end of the batch.
     * Missing in a batch() of jods 4.5: then the setter runs at once.
     */
    r?: (key: string, value: any) => void;
  };
  bd?: () => void; // bd: batchDetach, copies earlier state before a nested write
  sd: Map<Subscriber<T>, Set<string>>; // sd: subscriberDeps
  globals: Set<Subscriber<T>>; // globals: allSubscribers
  cbs: Map<Subscriber<T>, () => void>; // cbs: subscriberCallbacks
  cbMap: Map<() => void, Subscriber<T>>; // cbMap: callbackToSubscriber
  active: Set<Subscriber<T>>; // active: activeSubscriptions
  st?: WeakMap<Subscriber<T>, State>; // st: states of the subscribers
  rt?: any; // rt: running tracker that reads its old keys again, see settle()
  lz?: unknown; // lz: lazy, the wave whose calls do not move in `globals`
  ln?: number; // ln: how many of those there were
  fin?: typeof settle; // fin: for jods/batch, which cannot import it for free
  [STORE_QUIET]?: boolean;
  [STORE_QUIET0]?: boolean;
  [STORE_SNAP]?: Wave<T>;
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

/**
 * Each call of a subscriber lists its keys again, and moves it to the end of
 * `globals` if it is there. Most calls change nothing by that, so they only
 * count. This does what they left out, before anyone looks at `sd` or `globals`.
 */
export function settle(context: SubscriptionContext<any>): void {
  const { lz, rt, globals } = context;
  context.lz = context.rt = undefined;
  if (rt) {
    const sub = rt.f; // f: its subscriber
    if (rt.lz) globals.delete(sub);
    rt.lz = 0;
    rt.dp = new Set(rt.dp.q?.slice(0, rt.n)); // dp: live dependency set
    rt.dp.t = rt; // t: its tracker
    context.sd.set(sub, rt.dp);
  }
  // When every one of them ran, the order is the same.
  if (lz && context.ln! < globals.size)
    for (const sub of [...globals])
      if ((context.cbs.get(sub) as any)?.lz === lz) {
        globals.delete(sub);
        globals.add(sub);
      }
}

/**
 * Start a notify wave: the states that every subscriber of one change is given.
 * A subscriber that writes starts another wave inside this one. The returned
 * function goes back to the outer wave, which continues with the newer state
 * but keeps its own `previous`.
 */
export function openWave<T extends StoreState>(
  context: SubscriptionContext<T>,
  current: T,
  previous: T,
  pe: T | null | undefined = context.pe, // pe: previous evaluated snapshot
): () => void {
  settle(context);
  const { ck } = context;
  const o = context[STORE_SNAP];
  const wave: Wave<T> = (context[STORE_SNAP] = {
    current,
    previous: (ck.size && pe) || snapshotForSubscriber(previous, context),
    o,
    g: context[STORE_GEN] ?? 0,
  });
  return () => {
    if (o) o.current = evaluated(context, wave).current;
    context[STORE_SNAP] = o;
  };
}

/** The wave, with its computed keys evaluated. Done once, by its first reader. */
function evaluated<T extends StoreState>(
  context: SubscriptionContext<T>,
  wave: Wave<T>,
): Wave<T> {
  if (!wave.e) {
    context.pe = wave.current = snapshotForSubscriber(wave.current, context);
    wave.e = 1;
  }
  return wave;
}

/** Snapshot intent comes only from the formal parameter list. */
function isSnapshotStyleSubscriber(fn: (...args: any[]) => unknown): boolean {
  return !!fn.length || /^[^(]*\([^)]*(\.\.\.|=)/.test("" + fn);
}

/** Could `fn` look at the state it is called with? When unsure, yes. */
const takesState = (fn: (...args: any[]) => unknown): boolean =>
  isSnapshotStyleSubscriber(fn) || /arguments|native code|bytecode/.test("" + fn);

/** Remove this tracker (or its foreign wrapper) from each signal it is on. */
function detachFx(callback: any): void {
  callback._fx?.forEach((subs: Set<() => void>) => { // _fx: foreign subscription sets
    subs.delete(callback.__fw); // __fw: foreign wrapper
    subs.delete(callback);
  });
  callback._fx?.clear();
}

/**
 * Subscribe to store changes with automatic dependency tracking
 */
export const subscribe_impl = <T extends StoreState>(
  subscriber: Subscriber<T>,
  context: SubscriptionContext<T>,
  options?: { skipInitialCall?: boolean },
): Unsubscribe => {
  settle(context);
  const looks = takesState(subscriber as any);
  context.fin = settle;
  const states = (context.st ||= new WeakMap());
  const known = states.get(subscriber);
  const st: State = known || {};
  states.set(subscriber, st);
  // An element, or a function subscribed before: an older tracker can still run.
  if (known || (options as any)?.j) st.a = 1; // j: jods subscriber marker
  if (looks && !context.active.has(subscriber)) {
    // Added during a wave that skipped building its state: build it now.
    const wave = context[STORE_SNAP];
    if (wave && isUnseen(context))
      wave.current = getState_impl<T>(context.signals);
    context.vw = (context.vw || 0) + 1;
    context.po = undefined;
  }
  context.active.add(subscriber);
  if (!context.sd.has(subscriber)) context.sd.set(subscriber, new Set());
  st.z = st.on = 1;

  // Re-track deps around `run`. Empty reads that had prior deps (deferred UI
  // paints) keep the previous set so fine-grained filtering survives.
  // Own-store deps live in `sd` (notifySubscribersForProxySet). Cross-store
  // reads register on the other store's signal.subscribers via `._fx` and are
  // cleared here so switching away from that branch stops foreign notifies.
  // Own-store trackers stay off signal.subscribers (`._j`) to avoid double paint.
  const restorePrev = (
    prev: Set<string>,
    prevFx?: Set<() => void>[] | null,
    wasGlobal?: unknown,
  ): unknown => {
    const tc = trackingCallback as any; // tc: trackingCallback
    for (const k of prev) tc.dp.add(k); // dp: live dependency set
    for (const subs of prevFx || []) {
      subs.add((subs as any)._c ? tc : tc.__fw); // _c: computed subscriber-set tag; __fw: foreign wrapper
      tc._fx.add(subs); // _fx: foreign subscription sets
    }
    // Foreign-only subscribers have no prev deps but prevFx set — must restore
    // foreign regs without promoting to global. One that followed everything
    // (wasGlobal) still does, also when it read another store as well (#498).
    return wasGlobal || (!prev.size && !prevFx);
  };

  const retrack = (current: T, previous: T, lazy?: unknown) => {
    const { globals, sd } = context;
    const tc = trackingCallback as any; // tc: trackingCallback
    lazy &&= context.lz; // a computed that calls getState() settled it already
    if (!lazy) settle(context);
    const prev: Set<string> = (!st.a && tc.dp) || sd.get(subscriber)!;
    tc.dp = prev; // dp: live dependency set
    tc.n = 0; // n: how many of its keys it has read again
    const wasGlobal = (tc.lz = lazy) || globals.delete(subscriber); // lz: lazy
    context.rt = tc; // rt: running tracker
    if (st.a) settle(context);
    const prevFx = tc._fx?.size ? ([...tc._fx] as Set<() => void>[]) : null; // _fx: foreign subscription sets
    tc.__g = 0; // __g: global dependency flag
    if (prevFx) detachFx(tc);
    // Nest-safe: a subscribe() inside `run` must not clobber the outer tracker.
    const prevSub = getCurrentSubscriber();
    setCurrentSubscriber(trackingCallback);
    try {
      subscriber(current, previous);
    } catch (err) {
      // Partial or empty read then throw — drop the incomplete new set and
      // restore the previous own + foreign dependency snapshot.
      settle(context);
      tc.dp.clear(); // dp: live dependency set
      detachFx(tc);
      if (restorePrev(prev, prevFx, wasGlobal)) globals.add(subscriber);
      throw err;
    } finally {
      setCurrentSubscriber(prevSub);
    }
    const fx = tc._fx as Set<Set<() => void>> | undefined;
    if (context.rt && tc.n < prev.size) settle(context);
    context.rt = undefined;
    // Unsubscribed during run (self-unsub) — do not revive via restore/global.
    if (!st.on) return;
    // getState() → global (unrelated writes), even with computed own deps/fx.
    let all = tc.__g; // __g: global dependency flag
    // Empty own-store deps: become global (or restore prior own deps for
    // deferred UI). Snapshot-style + computed-only fx (`._c`) globalizes so
    // `(cur) => c()` still sees unrelated writes (main). Bare `() => c()`
    // stays on `.__pc` only. Foreign-store fx (no `._c`) must not globalize.
    if (!all && !tc.dp.size) {
      let hasForeign = 0;
      if (fx) for (const subs of fx) if (!(subs as any)._c) hasForeign = 1; // _c: computed subscriber-set tag
      if (!hasForeign) {
        if (!fx?.size) all = restorePrev(prev, prevFx, wasGlobal);
        else if (prev.size) restorePrev(prev);
        else
          all = isSnapshotStyleSubscriber(
            subscriber as (...args: any[]) => unknown,
          );
      }
    }
    if (tc.lz) {
      if (all) context.ln!++;
      else globals.delete(subscriber);
    } else if (all) globals.add(subscriber);
  };

  // lazy: called for its place in `globals`, see settle()
  const trackingCallback = (lazy?: unknown) => {
    const tc = trackingCallback as any; // tc: trackingCallback
    if (!st.on) return;
    if (st.z) {
      tc.__rq = 1; // __rq: requeue during busy subscribe
      return;
    }
    tc.__pc = 0; // __pc: pending computed store tracker
    const gen = context[STORE_GEN] ?? 0;
    const outer = context[STORE_SNAP];
    const again = tc.__rq; // __rq: requeue during busy subscribe
    tc.__rq = 0; // __rq: requeue during busy subscribe
    const ran = tc.__gen; // __gen: notify generation
    // Has run since this change was made, so it has seen it.
    const seen = outer && ran >= outer.g;
    if (!again && !tc.__fxn && seen) return; // __fxn: inside foreign wrapper
    tc.__gen = gen; // __gen: notify generation

    st.z = 1;
    const base = context.pb.value;
    // Called for another store's change after it has seen this wave: that is
    // a change of its own, from the state it was last shown to the state now.
    const close =
      (again || !outer || seen) &&
      openWave(
        context,
        isUnseen(context)
          ? base
          : getState_impl<T>(context.signals),
        base,
      );
    try {
      let wave: Wave<T> | undefined = evaluated(context, context[STORE_SNAP]!);
      const { current } = wave;
      let { previous } = wave;
      // Not told about the outer change yet: this run covers both.
      while ((wave = wave.o) && !(ran >= wave.g)) previous = wave.previous;
      retrack(current, previous, lazy);
    } finally {
      if (close) close();
      st.z = 0;
      // It wrote a key it had read: run it once more, as a change inside this
      // one, so those still waiting are given the newer state.
      if (tc.__rq && !again) trackingCallback(); // __rq: requeue during busy subscribe
      tc.__rq = 0; // __rq: requeue during busy subscribe
      tc.__gen = context[STORE_GEN] ?? gen; // __gen: notify generation
    }
  };
  (trackingCallback as any).st = st;
  (trackingCallback as any).f = subscriber; // f: its subscriber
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
    settle(context);
    if (context.active.delete(subscriber) && looks) context.vw!--;
    context.globals.delete(subscriber);

    const callback = context.cbs.get(subscriber);
    if (callback) {
      (callback as any).st.on = 0;
      context.cbMap.delete(callback);
      detachFx(callback);
    }

    context.sd.delete(subscriber);
    context.cbs.delete(subscriber);
    pruneIdleTombstones(context);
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
    subscriberBag.r.push(() => (st.z = 0));
    return unsubscribe;
  }

  try {
    if (!options?.skipInitialCall) {
      // Snapshot via signals WITHOUT registering trackingCallback on them.
      // Store subscribers are notified explicitly after writes (so computed
      // markDirty runs first during signal.write). Deps come from getTrap if
      // the subscriber reads the live proxy. Delivered snaps evaluate computed()
      // keys; getState() itself stays raw.
      const previous = context.pb.value;
      const current = getState_impl<T>(context.signals);
      const close = openWave(context, current, previous, null);
      try {
        retrack(
          evaluated(context, context[STORE_SNAP]!).current,
          context[STORE_SNAP]!.previous,
        );
      } finally {
        close();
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
      const initial = getState_impl<T>(context.signals);
      context.pe = snapshotForSubscriber(initial, context);
      context.globals.add(subscriber);
    }
  } catch (err) {
    unsubscribe();
    throw err;
  } finally {
    st.z = 0;
    // A write during the first call does not call the subscriber again.
    (trackingCallback as any).__rq = 0; // __rq: requeue during busy subscribe
  }

  return unsubscribe;
};

/**
 * Tell everyone about one change: first the other readers, then the subscribers
 * whose reads `concerns` accepts and those that want every change. Every one
 * runs. The first error is thrown after that.
 */
export function deliver<T extends StoreState>(
  context: SubscriptionContext<T>,
  current: T,
  previous: T,
  concerns: (deps: Set<string>) => boolean,
  held?: Set<() => void>, // held: other readers, from holdReaders()
  hasSubscribers = true,
): void {
  // Without subscribers, a computed of another store can still need its flush.
  const close = hasSubscribers ? openWave(context, current, previous) : undefined;
  // Marks who was called for this change. Its content: whose mark of an outer
  // wave it replaced.
  const wave: [State, unknown][] = [];
  let firstError: unknown;
  try {
    firstError = callReaders(held);
    const nested = context[STORE_SNAP]?.o;
    const notifyOne = (sub: Subscriber<T>, lazy?: unknown, cb?: any) => {
      // An element that is drawing has no callback: it is called itself.
      if (!cb || cb.st.a) cb = context.cbs.get(sub) || sub;
      const st: State = (cb.st ||= {});
      // Once for this change. One that ended itself and threw can still be listed.
      if (st.w === wave || (cb === sub && !context.active.has(sub))) return;
      if (nested) wave.push([st, st.w]);
      st.w = wave;
      try {
        if (cb === sub) cb(current, previous);
        else cb(lazy);
      } catch (e) {
        firstError ??= e;
      }
    };
    if (close) {
      context.sd.forEach((deps, sub) => {
        if (deps.size && concerns(deps)) notifyOne(sub, 0, (deps as any).t);
      });
      context.lz = wave;
      context.ln = 0;
      context.globals.forEach((sub) => notifyOne(sub, context.lz));
      settle(context);
    }

    const error = flushPendingComputedSubscribers();
    firstError ??= error;
  } finally {
    // Inside another wave: put back what that one noted.
    for (const [st, w] of wave.splice(0)) st.w = w;
    if (close) close();
  }
  if (firstError !== undefined) throw firstError;
}

export const notifySubscribersForProxySet = <T extends StoreState>(
  context: SubscriptionContext<T>,
  changedKey: string,
  held?: Set<() => void>, // held: other readers, from holdReaders()
) => {
  if (context[STORE_QUIET]) {
    const error = callReaders(held);
    if (error !== undefined) throw error;
    return;
  }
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
  // Missing only when jods/history threw while the key was being added.
  for (const k of context.ck)
    if (!(k in current)) (current as any)[k] = context.signals.get(k)![0]();

  // Advance pb before anyone runs, so a write they make builds on it. Keep
  // the stored base private from subscribers (#88).
  context.pb.value = current;
  if (unseen) context.po = current;
  const hasSubscribers = context.active.size > 0;
  if (hasSubscribers && !unseen) current = { ...current };

  const concerns = (deps: Set<string>) => deps.has(changedKey);
  deliver(context, current, previous, concerns, held, hasSubscribers);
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
  context.fin?.(context);
  const queue = (sub: Subscriber<T>) => {
    const cb = context.cbs.get(sub);
    if (cb) queuePendingCallback(cb, context);
  };
  context.sd.forEach((deps, sub) => {
    if (deps.has(key)) queue(sub);
  });
  context.globals.forEach(queue);
}
