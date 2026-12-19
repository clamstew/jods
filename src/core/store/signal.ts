import { Signal } from "../../types";

// Track the current subscriber function
let currentSubscriber: (() => void) | null = null;

// When > 0, signal writes update values but defer calling subscribers.
// Used by store.batch / beginBatch so N writes notify once at commit.
let notificationDeferralDepth = 0;
let deferralEpoch = 0;
const pendingSignalCallbacks = new Set<() => void>();

// Store trackers (`._j`) flagged by computed.markDirty. Flushed from every
// store notify wave and from flushDeferredSignalNotifications so cross-store
// computed subscribers are not stuck waiting on the writing store's cbs map.
const pendingComputedStoreTrackers = new Set<() => void>();

/**
 * Gets the currently active subscriber
 */
export const getCurrentSubscriber = () => currentSubscriber;

/**
 * Sets the current active subscriber
 */
export const setCurrentSubscriber = (fn: (() => void) | null) => {
  currentSubscriber = fn;
};

/**
 * True while signal writes should queue subscribers instead of calling them.
 */
export function isSignalNotificationDeferred(): boolean {
  return notificationDeferralDepth > 0;
}

/**
 * Begin deferring signal subscriber notifications (nestable).
 */
export function beginSignalNotificationDeferral(): void {
  if (notificationDeferralDepth === 0) {
    deferralEpoch++;
  }
  notificationDeferralDepth++;
}

/**
 * End one level of signal notification deferral.
 */
export function endSignalNotificationDeferral(): void {
  if (notificationDeferralDepth > 0) {
    notificationDeferralDepth--;
  }
}

/**
 * Queue a signal's current subscribers for a later flush (e.g. before delete).
 */
export function queueSignalSubscribers(
  read: (() => unknown) & { subscribers?: Set<() => void> }
): void {
  const subscribers = read.subscribers;
  if (!subscribers || subscribers.size === 0) return;
  for (const callback of subscribers) {
    pendingSignalCallbacks.add(callback);
  }
}

/**
 * Queue a store tracking callback for the deferred flush (batch peer writes).
 */
export function queuePendingCallback(cb: () => void): void {
  pendingSignalCallbacks.add(cb);
}

/**
 * Queue a callback for the deferred notify flush (e.g. computed.subscribers
 * reached via markDirty during a batch).
 */
export function queuePendingSignalCallback(callback: () => void): void {
  pendingSignalCallbacks.add(callback);
}

/**
 * Flag a store tracker for a single paint after computed.markDirty.
 * Shared across stores — flushed from every notify wave / deferred flush.
 */
export function flagPendingComputedSubscriber(cb: () => void): void {
  (cb as any).__pc = 1;
  pendingComputedStoreTrackers.add(cb);
}

/**
 * Run pending `.__pc` store trackers once. Optional `run` lets the writing
 * store dedupe against its own notify wave via notifyOne.
 */
export function flushPendingComputedSubscribers(
  run?: (cb: () => void) => void
): void {
  if (pendingComputedStoreTrackers.size === 0) return;
  const callbacks = [...pendingComputedStoreTrackers];
  pendingComputedStoreTrackers.clear();
  for (const callback of callbacks) {
    // Skip if the tracker already ran (cleared __pc) e.g. via foreign signal.write.
    if (!(callback as any).__pc) continue;
    (callback as any).__pc = 0;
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
  if (pendingSignalCallbacks.size === 0) return;
  const markDirtyCallbacks: Array<() => void> = [];
  const rest: Array<() => void> = [];
  for (const callback of pendingSignalCallbacks) {
    // #107 store trackers have no `__gen` until their first notify. Only
    // branded markDirty callbacks (`__m`) belong in phase 1.
    if ((callback as any).__m) {
      markDirtyCallbacks.push(callback);
    } else {
      rest.push(callback);
    }
  }
  pendingSignalCallbacks.clear();
  for (const callback of rest) {
    pendingSignalCallbacks.add(callback);
  }
  for (const callback of markDirtyCallbacks) {
    callback();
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
  if (pendingSignalCallbacks.size) {
    const callbacks = [...pendingSignalCallbacks];
    pendingSignalCallbacks.clear();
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
  notificationDeferralDepth = 0;
  pendingSignalCallbacks.clear();
  pendingComputedStoreTrackers.clear();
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
    if (currentSubscriber && !(currentSubscriber as any)._j) {
      subscribers.add(currentSubscriber);
    }
    // Expose subscribers set for cleanup during unsubscribe
    (read as any).subscribers = subscribers;
    return value;
  }

  function write(newValue: T): boolean {
    // Revive-after-delete may rewrite the tombstone value (`undefined`).
    // Object.is would skip markDirty and leave in-check computeds stale.
    const force = (read as any).N;
    if (force) (read as any).N = 0;
    else if (Object.is(value, newValue)) return false;
    value = newValue;

    if (subscribers.size === 0) return true;

    // During store.batch, queue into a Set (dedupes) for one flush (#90).
    if (notificationDeferralDepth > 0) {
      // Mid-batch: branded markDirty (__m) cascade now; others stay queued.
      // Queue each signal's non-markDirty subscribers once per deferral epoch (#90).
      const firstInEpoch = (read as any)._de !== deferralEpoch;
      if (firstInEpoch) (read as any)._de = deferralEpoch;
      for (const callback of subscribers) {
        if ((callback as any).__m) callback();
        else if (firstInEpoch) pendingSignalCallbacks.add(callback);
      }
      return true;
    }

    // Computed markDirty (no __gen) before store trackingCallbacks so
    // subscribers that read computeds see fresh values in the same wave.
    const callbacksToRun = [...subscribers];
    for (const callback of callbacksToRun) {
      if ((callback as any).__gen === undefined) callback();
    }
    for (const callback of callbacksToRun) {
      if ((callback as any).__gen !== undefined) callback();
    }
    return true;
  }

  return [read, write];
}
