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
  p: Set<() => void>; // p: pendingSignalCallbacks
  c: Set<() => void>; // c: pendingComputedStoreTrackers
};

const SIGNAL_DEFERRAL = /*#__PURE__*/ Symbol.for("jods.sd"); // sd: signalDeferral

const signalDeferral: SignalDeferralState = ((globalThis as any)[
  SIGNAL_DEFERRAL
] ??= {
  d: 0,
  p: new Set(),
  c: new Set(),
});

/**
 * True while signal writes should queue subscribers instead of calling them.
 */
export function isSignalNotificationDeferred(): boolean {
  return signalDeferral.d > 0;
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
  read: (() => unknown) & { subscribers?: Set<() => void> }
): void {
  const subscribers = read.subscribers;
  if (subscribers)
    for (const callback of subscribers) signalDeferral.p.add(callback);
}

/**
 * Queue a store tracking callback for the deferred flush (batch peer writes).
 */
export function queuePendingCallback(cb: () => void): void {
  signalDeferral.p.add(cb);
}

/**
 * Flag a store tracker for a single paint after computed.markDirty.
 * Shared across stores. Flushed from every notify wave / deferred flush.
 */
export function flagPendingComputedSubscriber(cb: () => void): void {
  (cb as any).__pc = 1; // __pc: pending computed store tracker
  signalDeferral.c.add(cb);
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
  signalDeferral.p.clear();
  signalDeferral.c.clear();
}

/**
 * Creates a signal with the given initial value
 * @param initialValue The initial value of the signal
 * @returns A tuple of [read, write] functions
 */
export function createSignal<T>(initialValue: T): Signal<T> {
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
    if (signalDeferral.d) {
      // Mid-batch: branded markDirty (__m) cascade now; others stay queued.
      for (const callback of subscribers) {
        if ((callback as any).__m) callback(); // __m: markDirty brand
        else signalDeferral.p.add(callback);
      }
      return true;
    }

    for (const callback of [...subscribers]) callback();
    return true;
  }

  (read as any).subscribers = subscribers;
  return [read, write];
}
