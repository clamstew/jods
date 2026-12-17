import { Signal } from "../../types";

// Track the current subscriber function
let currentSubscriber: (() => void) | null = null;

// When > 0, signal writes update values but defer calling subscribers.
// Used by store.batch / beginBatch so N writes notify once at commit.
let notificationDeferralDepth = 0;
/** Bumped each time an outer deferral begins; signals queue subscribers once per epoch. */
let deferralEpoch = 0;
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

    // During store.batch, queue each signal's subscribers once per deferral
    // epoch instead of on every write (#90).
    if (notificationDeferralDepth > 0) {
      if ((read as any)._de !== deferralEpoch) {
        (read as any)._de = deferralEpoch;
        for (const callback of subscribers) {
          pendingSignalCallbacks.add(callback);
        }
      }
      return true;
    }

    // Notify all direct subscribers for this signal (e.g., computed's markDirty)
    const callbacksToRun = [...subscribers];
    for (const callback of callbacksToRun) {
      callback();
    }
    return true;
  }

  return [read, write];
}
