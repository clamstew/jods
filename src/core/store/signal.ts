import { Signal } from "../../types";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./subscriber-bag";
export { getCurrentSubscriber, setCurrentSubscriber };

// When > 0, signal writes update values but defer calling subscribers.
// Used by jods/batch so N writes notify once at commit.
// Shared on globalThis so mixed ESM/CJS loads defer the same writes.
type SignalDeferralState = {
  d: number; // d: notificationDeferralDepth
  i: number; // i: nestedArrayFlushIsolate
  p: Set<() => void>; // p: pendingSignalCallbacks
  c: Set<() => void>; // c: pendingComputedStoreTrackers
  s: { p: Set<() => void>; c: Set<() => void> }[]; // s: savedQueueStack
  a: object[]; // a: storesWithOpenBatchQueues
  w?: object; // w: writingStoreContext
};

const SIGNAL_DEFERRAL = /*#__PURE__*/ Symbol.for("jods.sd"); // sd: signalDeferral

const signalDeferral: SignalDeferralState = ((globalThis as any)[
  SIGNAL_DEFERRAL
] ??= {
  d: 0,
  i: 0,
  p: new Set(),
  c: new Set(),
  s: [],
  a: [],
});

function pushQueues(): void {
  signalDeferral.s.push({ p: signalDeferral.p, c: signalDeferral.c });
  signalDeferral.p = new Set();
  signalDeferral.c = new Set();
}

function popQueues(): void {
  const prev = signalDeferral.s.pop();
  if (prev) {
    signalDeferral.p = prev.p;
    signalDeferral.c = prev.c;
  }
}

/**
 * True while signal writes should queue subscribers instead of calling them.
 */
export function isSignalNotificationDeferred(): boolean {
  return signalDeferral.d > 0;
}

/** True when this store's writes should queue instead of notifying now. */
export function isStoreNotificationDeferred(sc?: object): boolean { // sc: subscriptionContext
  sc ||= signalDeferral.w;
  if ((sc as any)?.bq) return true; // bq: batchQueues
  return signalDeferral.d > 0 && (!!signalDeferral.i || !sc);
}

function pendingFor(sc?: object): Set<() => void> { // sc: subscriptionContext
  sc ||= signalDeferral.w;
  return (sc as any)?.bq?.p || signalDeferral.p; // bq: batchQueues
}

function flaggedFor(sc?: object): Set<() => void> { // sc: subscriptionContext
  sc ||= signalDeferral.w;
  return (sc as any)?.bq?.c || signalDeferral.c; // bq: batchQueues
}

/**
 * Begin deferring signal subscriber notifications (nestable).
 */
export function beginSignalNotificationDeferral(): void {
  signalDeferral.d++;
}

/**
 * End one level of signal notification deferral.
 */
export function endSignalNotificationDeferral(): void {
  if (signalDeferral.d) signalDeferral.d--;
}

/**
 * Queue a signal's current subscribers for a later flush (e.g. before delete).
 */
export function queueSignalSubscribers(
  read: (() => unknown) & { subscribers?: Set<() => void> },
  sc?: object // sc: subscriptionContext
): void {
  const subscribers = read.subscribers;
  const pending = pendingFor(sc);
  if (subscribers) for (const callback of subscribers) pending.add(callback);
}

/**
 * Queue a store tracking callback for the deferred flush (batch peer writes).
 */
export function queuePendingCallback(cb: () => void, sc?: object): void { // sc: subscriptionContext
  pendingFor(sc).add(cb);
}

/**
 * Flag a store tracker for a single paint after computed.markDirty.
 * Shared across stores. Flushed from every notify wave / deferred flush.
 */
export function flagPendingComputedSubscriber(
  cb: () => void,
  sc?: object // sc: subscriptionContext
): void {
  (cb as any).__pc = 1; // __pc: pending computed store tracker
  flaggedFor(sc).add(cb);
}

/**
 * Run pending `.__pc` store trackers once. Optional `run` lets the writing
 * store dedupe against its own notify wave via notifyOne.
 */
export function flushPendingComputedSubscribers(
  run?: (cb: () => void) => void
): void {
  if (!signalDeferral.c.size) return;
  const callbacks = [...signalDeferral.c];
  signalDeferral.c.clear();
  for (const callback of callbacks) {
    // Skip if the tracker already ran (cleared __pc) e.g. via foreign signal.write.
    if (!(callback as any).__pc) continue; // __pc: pending computed store tracker
    (callback as any).__pc = 0; // __pc: pending computed store tracker
    if (run) {
      run(callback);
    } else {
      try {
        callback();
      } catch {
        // Ignore subscriber errors
      }
    }
  }
}

/**
 * Phase 1 of batch flush: run deferred markDirty callbacks (no `__gen`) so
 * computeds flip dirty before the snapshot is built. Leaves store
 * trackingCallbacks (`__gen` set) in the pending set for phase 2 once
 * STORE_SNAP is ready. While still deferred, markDirty queues its
 * computed.subscribers into the pending set (see computed.ts).
 */
export function flushDeferredMarkDirtyCallbacks(): void {
  if (!signalDeferral.p.size) return;
  const pending = [...signalDeferral.p];
  signalDeferral.p.clear();
  for (const callback of pending) {
    // #107 store trackers have no `__gen` until first notify. Phase 1 is `__m` only.
    if ((callback as any).__m) callback(); // __m: markDirty brand
    else signalDeferral.p.add(callback);
  }
}

/**
 * Run each deferred signal callback once. Call while deferral is still active
 * so computed `markDirty` only flips dirty bits and does not cascade notifies;
 * store tracking callbacks in the pending set still run exactly once.
 * Then flush any `.__pc` trackers markDirty flagged during that pass.
 */
export function flushDeferredSignalNotifications(): void {
  let firstError: unknown;
  if (signalDeferral.p.size) {
    const callbacks = [...signalDeferral.p];
    signalDeferral.p.clear();
    for (const callback of callbacks) {
      try {
        callback();
      } catch (e) {
        firstError ??= e;
      }
    }
  }
  flushPendingComputedSubscribers();
  if (firstError !== undefined) throw firstError;
}

/**
 * Drop deferred callbacks and reset deferral depth (tests / error recovery).
 */
export function resetSignalNotificationDeferral(): void {
  signalDeferral.d = 0;
  signalDeferral.i = 0;
  signalDeferral.p.clear();
  signalDeferral.c.clear();
  signalDeferral.s.length = 0;
  for (const sc of signalDeferral.a) delete (sc as any).bq; // bq: batchQueues
  signalDeferral.a.length = 0;
  signalDeferral.w = undefined;
}

/** Open per-store pending queues for an outer batch. */
export function beginStoreQueues(sc: object): void { // sc: subscriptionContext
  (sc as any).bq = { p: new Set(), c: new Set() }; // bq: batchQueues
  signalDeferral.a.push(sc);
}

/** Drop per-store pending queues after the outer batch flush. */
export function endStoreQueues(sc: object): void { // sc: subscriptionContext
  delete (sc as any).bq; // bq: batchQueues
  const a = signalDeferral.a;
  const i = a.lastIndexOf(sc);
  if (i >= 0) a.splice(i, 1);
}

/** Run `work` against this store's batch queues when they are open. */
export function withStoreQueues(sc: object, work: () => void): void { // sc: subscriptionContext
  const storeQ = (sc as any).bq; // bq: batchQueues
  if (!storeQ) return work();
  const p = signalDeferral.p;
  const c = signalDeferral.c;
  signalDeferral.p = storeQ.p;
  signalDeferral.c = storeQ.c;
  try {
    work();
  } finally {
    signalDeferral.p = p;
    signalDeferral.c = c;
  }
}

/**
 * Defer `work`, then flush only the callbacks queued by `work`.
 * Used so a nested array write on one store cannot flush another store's batch.
 */
export function flushIsolated(work: () => void): void {
  const prevI = signalDeferral.i;
  signalDeferral.i = 1;
  pushQueues();
  beginSignalNotificationDeferral();
  try {
    work();
  } finally {
    endSignalNotificationDeferral();
  }
  try {
    flushDeferredSignalNotifications();
  } finally {
    popQueues();
    signalDeferral.i = prevI;
  }
}

/**
 * Creates a signal with the given initial value
 * @param initialValue The initial value of the signal
 * @returns A tuple of [read, write] functions
 */
export function createSignal<T>(initialValue: T, sc?: object): Signal<T> { // sc: subscriptionContext
  let value = initialValue;
  const subscribers = new Set<() => void>();

  function read(): T {
    // Register computed markDirty (etc). Store trackers tagged `._j` notify
    // only via notifySubscribersForProxySet (one paint per write).
    const sub = getCurrentSubscriber();
    if (sub && !(sub as any)._j) subscribers.add(sub); // _j: jods store tracker
    return value;
  }

  function write(newValue: T): boolean {
    // Revive-after-delete may rewrite the tombstone value (`undefined`).
    // Object.is would skip markDirty and leave in-check computeds stale.
    const force = (read as any).N; // N: force write after revive
    if (force) (read as any).N = 0; // N: force write after revive
    else if (Object.is(value, newValue)) return false;
    value = newValue;

    if (!subscribers.size) return true;

    // During jods/batch, queue into a Set (dedupes) for one flush (#90).
    // Store-tagged signals defer only while that store is batching, unless a
    // nested-array isolate is active. Untagged signals keep global deferral.
    const owner = (read as any).sc as object | undefined; // sc: subscriptionContext
    const storeQ = (owner as any)?.bq; // bq: batchQueues
    const prevW = signalDeferral.w;
    if (owner) signalDeferral.w = owner;
    try {
      if (storeQ || (signalDeferral.d && (signalDeferral.i || !owner))) {
        const pending = storeQ ? storeQ.p : signalDeferral.p;
        // Mid-batch: branded markDirty (__m) cascade now; others stay queued.
        for (const callback of subscribers) {
          if ((callback as any).__m) callback(); // __m: markDirty brand
          else pending.add(callback);
        }
        return true;
      }

      for (const callback of [...subscribers]) callback();
      return true;
    } finally {
      signalDeferral.w = prevW;
    }
  }

  (read as any).subscribers = subscribers;
  if (sc) (read as any).sc = sc; // sc: subscriptionContext
  return [read, write];
}
