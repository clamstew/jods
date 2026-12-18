import { Signal } from "../../types";

// Track the current subscriber function
let currentSubscriber: (() => void) | null = null;

// When > 0, signal writes update values but defer calling subscribers.
// Used by store.batch / beginBatch so N writes notify once at commit.
let notificationDeferralDepth = 0;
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
 * Read a signal (or any fn) without registering the active subscriber.
 * Used by set traps for equality checks so writes inside a tracked
 * subscriber do not subscribe that writer to the key being written.
 */
export function untracked<T>(fn: () => T): T {
  const prev = currentSubscriber;
  currentSubscriber = null;
  try {
    return fn();
  } finally {
    currentSubscriber = prev;
  }
}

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

/** Queue one callback for the next deferred-signal flush (deduped). */
export function queuePendingSignalCallback(cb: () => void): void {
  pendingSignalCallbacks.add(cb);
}

/**
 * Queue a store tracking callback for the deferred flush (batch peer writes).
 */
export function queuePendingCallback(cb: () => void): void {
  pendingSignalCallbacks.add(cb);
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
 * Store contexts tagged on pending trackingCallbacks (`__sc`), if any.
 * Used to close foreign-store notify waves after a cross-store batch flush.
 */
export function pendingSignalStoreContexts(): Set<object> {
  const stores = new Set<object>();
  for (const callback of pendingSignalCallbacks) {
    const sc = (callback as any).__sc;
    if (sc) stores.add(sc);
  }
  return stores;
}

/**
 * Run each deferred signal callback once. Call while deferral is still active
 * so computed `markDirty` only flips dirty bits and does not cascade notifies;
 * store tracking callbacks in the pending set still run exactly once.
 * Then flush any `.__pc` trackers markDirty flagged during that pass.
 * Subscriber errors are isolated so later callbacks still run; the first error
 * is rethrown after the flush so callers still see the failure (as on main).
 */
export function flushDeferredSignalNotifications(): void {
  let firstError: unknown;
  if (pendingSignalCallbacks.size > 0) {
    const callbacks = [...pendingSignalCallbacks];
    pendingSignalCallbacks.clear();
    for (const callback of callbacks) {
      try {
        callback();
      } catch (e) {
        if (firstError === undefined) firstError = e;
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
    if (currentSubscriber !== null && !(currentSubscriber as any)._j) {
      subscribers.add(currentSubscriber);
      ((currentSubscriber as any)._fx ??= new Set()).add(subscribers);
    }
    return value;
  }
  // Expose immediately so delete→re-add can rebind before the first read.
  (read as any).subscribers = subscribers;

  function write(newValue: T): boolean {
    // Revive-after-delete may rewrite the tombstone value (`undefined`).
    // Object.is would skip markDirty and leave in-check computeds stale.
    const force = (read as any).N;
    if (force) (read as any).N = 0;
    else if (Object.is(value, newValue)) return false;
    value = newValue;

    if (subscribers.size === 0) return true;

    const callbacksToRun = [...subscribers];

    if (notificationDeferralDepth > 0) {
      // Mid-batch: branded markDirty (__m) cascade now; others stay queued.
      // Compatible with #121's atomic array syncSignals deferral.
      for (const callback of callbacksToRun) {
        if ((callback as any).__m) callback();
        else pendingSignalCallbacks.add(callback);
      }
      return true;
    }
    // Eager path: run branded markDirty before store trackers so computeds are
    // dirty before any subscriber reads them (Set order is insertion order).
    for (const cb of callbacksToRun) {
      if ((cb as any).__m) cb();
    }
    for (const cb of callbacksToRun) {
      if (!(cb as any).__m) cb();
    }
    return true;
  }

  return [read, write];
}
