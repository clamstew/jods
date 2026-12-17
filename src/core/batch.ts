import type { Store, StoreState } from "./store";
import { ProxyContext } from "./store/types";
import { SubscriptionContext } from "./store/subscription";
import { getState_impl } from "./store/state";
import { isComputed, markAllComputedDirty } from "./computed-value";
import {
  beginSignalNotificationDeferral,
  endSignalNotificationDeferral,
  flushDeferredSignalNotifications,
  resetSignalNotificationDeferral,
} from "./store/signal";
import type { Subscriber } from "../types";

// Track active batches globally
const batchStack: Array<{
  changes: Map<string, any>;
  storeCtx: BatchStoreContext<any>;
}> = [];

// Type for the store context with batching
export interface BatchStoreContext<T extends StoreState> {
  proxyContext: ProxyContext<T> & {
    subscriptionContext: SubscriptionContext<T>;
  };
  storeProxy: T & Store<T>;
}

/**
 * Reset batch state completely - used for testing only
 */
export function resetBatchState(): void {
  batchStack.length = 0;
  resetSignalNotificationDeferral();
}

/**
 * Determines if batching is currently active
 */
export function isBatchActive(): boolean {
  return batchStack.length > 0;
}

/**
 * Clear batch stack - used for testing and error recovery
 */
export function clearBatchStack(): void {
  batchStack.length = 0;
}

/**
 * Records a change to the current batch if batching is active
 */
export function recordBatchChange(key: string, value: any): boolean {
  if (batchStack.length === 0) return false;

  batchStack[batchStack.length - 1].changes.set(key, value);
  return true;
}

/**
 * Flush deferred signal notifications once and advance previousState.
 * Must run while deferral is still active so computed markDirty does not cascade.
 * Also delivers one shared snapshot to whole-store subscribers that nested-only
 * writes would otherwise miss (they are not registered on nested signals).
 */
function flushOuterBatchNotifications<T extends StoreState>(
  storeCtx: BatchStoreContext<T>
): void {
  const { proxyContext, storeProxy } = storeCtx;
  const { subscriptionContext, signals, definedComputedKeys } = proxyContext;

  if (proxyContext.definedComputedKeys.size > 0) {
    markAllComputedDirty(storeProxy, proxyContext.definedComputedKeys);
  }

  // One notify wave for signal-deferred callbacks + whole-store catch-up.
  subscriptionContext.notifyGeneration =
    (subscriptionContext.notifyGeneration ?? 0) + 1;
  const previous = proxyContext.previousStateContainer.value;
  const current = getState_impl(signals, definedComputedKeys, storeProxy);
  subscriptionContext.notificationSnapshot = { current, previous };

  flushDeferredSignalNotifications();

  // Nested-only mutations never queued store trackingCallbacks on root signals.
  // Deliver once to global / remaining subscribers, deduped by notifyGeneration.
  if (subscriptionContext.activeSubscriptions.size > 0) {
    const notified = new Set<Subscriber<T>>();
    const run = (sub: Subscriber<T>) => {
      if (
        notified.has(sub) ||
        !subscriptionContext.activeSubscriptions.has(sub) ||
        subscriptionContext.trackingInProgress.has(sub)
      ) {
        return;
      }
      const callback = subscriptionContext.subscriberCallbacks.get(sub);
      if (
        callback &&
        (callback as any).__gen === subscriptionContext.notifyGeneration
      ) {
        notified.add(sub);
        return;
      }
      notified.add(sub);
      if (callback) {
        callback();
      } else if (typeof sub === "function") {
        sub(current, previous);
      }
    };
    subscriptionContext.subscriberDeps.forEach((_deps, sub) => run(sub));
    for (const sub of subscriptionContext.allSubscribers) {
      run(sub);
    }
  }

  subscriptionContext.notificationSnapshot = null;
  endSignalNotificationDeferral();

  proxyContext.previousStateContainer.value = current;
}

/**
 * Execute a function in a batched context, deferring subscriber notifications
 * until all changes are complete
 */
export function batch<T extends StoreState, R>(
  storeCtx: BatchStoreContext<T>,
  fn: () => R,
  _batchName?: string
): R {
  const isOuterBatch = batchStack.length === 0;
  const { subscriptionContext: context } = storeCtx.proxyContext;

  // Store the original suppressNotifications state
  const originalSuppressNotifications = context.suppressNotifications;

  // Start a new batch
  batchStack.push({
    changes: new Map(),
    storeCtx,
  });

  // Enable suppressNotifications during batch operation
  context.suppressNotifications = true;

  if (isOuterBatch) {
    beginSignalNotificationDeferral();
  }

  let result!: R;
  let error: unknown;

  try {
    result = fn();

    // Inner batches: refresh computed values so subsequent reads see updates
    if (!isOuterBatch && storeCtx.proxyContext.definedComputedKeys.size > 0) {
      markAllComputedDirty(
        storeCtx.storeProxy,
        storeCtx.proxyContext.definedComputedKeys
      );
    }
  } catch (e) {
    error = e;
  } finally {
    if (batchStack.length > 0) {
      const currentBatch = batchStack.pop()!;

      if (isOuterBatch) {
        if (currentBatch.changes.size > 0) {
          applyBatchedChanges(currentBatch.storeCtx, currentBatch.changes);
        } else {
          // Nested-only writes: still flush deferred signal notifications once
          flushOuterBatchNotifications(currentBatch.storeCtx);
        }
      } else if (currentBatch.changes.size > 0) {
        // Merge nested batch changes into the parent
        const parentBatch = batchStack[batchStack.length - 1];
        currentBatch.changes.forEach((value, key) => {
          parentBatch.changes.set(key, value);
        });
      }
    }

    // Restore original suppressNotifications only on the outer batch
    if (isOuterBatch) {
      context.suppressNotifications = originalSuppressNotifications;
    }

    if (error !== undefined) {
      clearBatchStack();
      resetSignalNotificationDeferral();
      context.suppressNotifications = originalSuppressNotifications;
      throw error;
    }
  }

  return result;
}

/**
 * Begin a manual batch update sequence
 */
export function beginBatch<T extends StoreState>(
  storeCtx: BatchStoreContext<T>,
  _batchName?: string
): void {
  const { subscriptionContext: context } = storeCtx.proxyContext;

  if (batchStack.length === 0) {
    context.originalSuppressNotifications = context.suppressNotifications;
    beginSignalNotificationDeferral();
  }

  context.suppressNotifications = true;

  batchStack.push({
    changes: new Map(),
    storeCtx,
  });
}

/**
 * Commit changes from a manual batch update
 */
export function commitBatch(): void {
  if (batchStack.length === 0) {
    return;
  }

  const currentBatch = batchStack.pop()!;
  const ctx = currentBatch.storeCtx;
  const { subscriptionContext: context } = ctx.proxyContext;
  const isOuter = batchStack.length === 0;

  if (!isOuter && currentBatch.changes.size > 0) {
    // Merge into the parent manual batch (same as nested store.batch)
    const parentBatch = batchStack[batchStack.length - 1];
    currentBatch.changes.forEach((value, key) => {
      parentBatch.changes.set(key, value);
    });
    return;
  }

  if (currentBatch.changes.size > 0) {
    applyBatchedChanges(ctx, currentBatch.changes);
  } else if (isOuter) {
    flushOuterBatchNotifications(ctx);
  }

  if (isOuter && context.originalSuppressNotifications !== undefined) {
    context.suppressNotifications = context.originalSuppressNotifications;
    delete context.originalSuppressNotifications;
  }
}

/**
 * Finish a batch: apply deferred settable computeds, then notify once.
 * Regular values and deletions were already applied during the batch for live reads.
 */
function applyBatchedChanges<T extends StoreState>(
  storeCtx: BatchStoreContext<T>,
  changes: Map<string, any>
): void {
  const { proxyContext, storeProxy } = storeCtx;
  const { subscriptionContext: context } = proxyContext;

  const originalSuppressNotifications = context.suppressNotifications;
  context.suppressNotifications = true;

  try {
    // Apply settable computed setters that were deferred during the batch.
    for (const [key, value] of changes.entries()) {
      if (!proxyContext.definedComputedKeys.has(key)) continue;
      const computedDefinition = Reflect.get(storeProxy, key);
      if (
        isComputed(computedDefinition) &&
        typeof (computedDefinition as any).set === "function"
      ) {
        (computedDefinition as any).set.call(storeProxy, value);
      }
    }

    context.suppressNotifications = false;
    flushOuterBatchNotifications(storeCtx);
  } finally {
    context.suppressNotifications = originalSuppressNotifications;
  }
}
