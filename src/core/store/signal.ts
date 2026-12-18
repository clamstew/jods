import { Signal } from "../../types";

/** Active tracking callback (null when untracked). Exported for hot-path reads (#92). */
export let cs: (() => void) | null = null;

/** In-flight computed() recompute depth (#91). */
export const cr = { d: 0 };

// When > 0, signal writes update values but defer calling subscribers.
// Used by store.batch / beginBatch so N writes notify once at commit.
let notificationDeferralDepth = 0;
const pendingSignalCallbacks = new Set<() => void>();

/**
 * Gets the currently active subscriber
 */
export const getCurrentSubscriber = () => cs;

/**
 * Sets the current active subscriber
 */
export const setCurrentSubscriber = (fn: (() => void) | null) => {
  cs = fn;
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
    if (cs !== null) {
      subscribers.add(cs);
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

    // Mid-batch: markDirty (no __gen) now; store trackingCallbacks stay queued.
    if (notificationDeferralDepth > 0) {
      for (const cb of subscribers) {
        if ((cb as any).__gen === undefined) cb();
        else pendingSignalCallbacks.add(cb);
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
