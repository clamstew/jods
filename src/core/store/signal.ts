import { Signal } from "../../types";

// Track the current subscriber function
let currentSubscriber: (() => void) | null = null;

/**
 * Depth of in-flight `computed()` recomputes. getTrap uses this to read
 * dependency signals without the full proxy bookkeeping (#91).
 */
let computedReadDepth = 0;

export function beginComputedRead(): void {
  computedReadDepth++;
}

export function endComputedRead(): void {
  if (computedReadDepth > 0) computedReadDepth--;
}

export function isComputedReadActive(): boolean {
  return computedReadDepth > 0;
}

// When > 0, signal writes update values but defer calling subscribers.
// Used by store.batch / beginBatch so N writes notify once at commit.
let notificationDeferralDepth = 0;
const pendingSignalCallbacks = new Set<() => void>();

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
 * Queue a callback for the deferred notify flush (e.g. computed.subscribers
 * reached via markDirty during a batch).
 */
export function queuePendingSignalCallback(callback: () => void): void {
  pendingSignalCallbacks.add(callback);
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
    if ((callback as any).__gen === undefined) {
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
 */
export function flushDeferredSignalNotifications(): void {
  if (pendingSignalCallbacks.size === 0) return;
  const callbacks = [...pendingSignalCallbacks];
  pendingSignalCallbacks.clear();
  for (const callback of callbacks) {
    callback();
  }
}

/**
 * Drop deferred callbacks and reset deferral depth (tests / error recovery).
 */
export function resetSignalNotificationDeferral(): void {
  notificationDeferralDepth = 0;
  pendingSignalCallbacks.clear();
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
    // Track the current subscriber if one is active
    if (currentSubscriber !== null) {
      subscribers.add(currentSubscriber);
    }
    // Expose subscribers set for cleanup during unsubscribe
    (read as any).subscribers = subscribers;
    return value;
  }

  function write(newValue: T): boolean {
    // Use Object.is for proper equality check
    if (Object.is(value, newValue)) return false;
    value = newValue;

    if (subscribers.size === 0) return true;

    // During store.batch, queue into a Set (dedupes) for one flush (#90).
    if (notificationDeferralDepth > 0) {
      for (const callback of subscribers) {
        pendingSignalCallbacks.add(callback);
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
