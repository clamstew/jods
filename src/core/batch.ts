import type { Store, StoreState } from "./store";
import { ProxyContext } from "./store/types";
import { SubscriptionContext } from "./store/subscription";
import { Subscriber } from "../types";
import { isComputed, markAllComputedDirty } from "./computed-value";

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

      if (isOuterBatch && currentBatch.changes.size > 0) {
        applyBatchedChanges(currentBatch.storeCtx, currentBatch.changes);
      } else if (!isOuterBatch && currentBatch.changes.size > 0) {
        // Merge nested batch changes into the parent
        const parentBatch = batchStack[batchStack.length - 1];
        currentBatch.changes.forEach((value, key) => {
          parentBatch.changes.set(key, value);
        });
      }
    }

    // Outer batch: force computed refresh after applying changes
    if (
      isOuterBatch &&
      storeCtx.proxyContext.definedComputedKeys.size > 0
    ) {
      markAllComputedDirty(
        storeCtx.storeProxy,
        storeCtx.proxyContext.definedComputedKeys
      );
    }

    // Restore original suppressNotifications only on the outer batch
    if (isOuterBatch) {
      context.suppressNotifications = originalSuppressNotifications;
    }

    if (error !== undefined) {
      clearBatchStack();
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

  if (currentBatch.changes.size > 0) {
    applyBatchedChanges(ctx, currentBatch.changes);
  }

  if (
    batchStack.length === 0 &&
    context.originalSuppressNotifications !== undefined
  ) {
    context.suppressNotifications = context.originalSuppressNotifications;
    delete context.originalSuppressNotifications;
  }
}

/**
 * Apply all batched changes and notify subscribers once
 */
function applyBatchedChanges<T extends StoreState>(
  storeCtx: BatchStoreContext<T>,
  changes: Map<string, any>
): void {
  const { proxyContext, storeProxy } = storeCtx;
  const { subscriptionContext: context } = proxyContext;

  // Capture state before any changes
  const previousState = { ...proxyContext.previousStateContainer.value };

  const originalSuppressNotifications = context.suppressNotifications;
  context.suppressNotifications = true;

  try {
    // Apply direct value changes (skip computed keys for the setter pass)
    for (const [key, value] of changes.entries()) {
      if (proxyContext.definedComputedKeys.has(key)) {
        continue;
      }

      if (value === undefined) {
        try {
          delete (storeProxy as any)[key];
        } catch {
          proxyContext.signals.delete(key);
          proxyContext.definedComputedKeys.delete(key);
        }
      } else {
        (storeProxy as any)[key] = value;
      }
    }

    // Apply settable computed properties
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

    // markAllComputedDirty both dirties and force-evaluates
    if (proxyContext.definedComputedKeys.size > 0) {
      markAllComputedDirty(storeProxy, proxyContext.definedComputedKeys);
    }

    // Batch API methods are non-enumerable, so spreads are already clean
    const currentState = { ...storeProxy };

    context.suppressNotifications = false;

    notifyBatchSubscribers(
      context,
      currentState as T,
      previousState as T,
      Array.from(changes.keys())
    );
  } finally {
    context.suppressNotifications = originalSuppressNotifications;
  }
}

/**
 * Notify subscribers after a batch update
 */
function notifyBatchSubscribers<T extends StoreState>(
  context: SubscriptionContext<T>,
  currentState: T,
  previousState: T,
  changedKeys: string[]
): void {
  if (context.suppressNotifications) {
    return;
  }

  const notifiedSubscribers = new Set<Subscriber<T>>();

  changedKeys.forEach((key) => {
    context.subscriberDeps.forEach((deps, sub) => {
      if (
        deps.has(key) &&
        context.activeSubscriptions.has(sub) &&
        !context.trackingInProgress.has(sub) &&
        !notifiedSubscribers.has(sub)
      ) {
        notifiedSubscribers.add(sub);
      }
    });
  });

  context.allSubscribers.forEach((sub) => {
    if (
      context.activeSubscriptions.has(sub) &&
      !context.trackingInProgress.has(sub) &&
      !notifiedSubscribers.has(sub)
    ) {
      notifiedSubscribers.add(sub);
    }
  });

  notifiedSubscribers.forEach((sub) => {
    const callback = context.subscriberCallbacks.get(sub);
    if (callback) {
      try {
        context.trackingInProgress.add(sub);
        callback();
      } finally {
        context.trackingInProgress.delete(sub);
      }
    } else if (typeof sub === "function") {
      sub(currentState, previousState);
    }
  });
}
