import type { Store, StoreState } from "./store";
import { ProxyContext } from "./store/types";
import { SubscriptionContext } from "./store/subscription";
import { getState_impl } from "./store/state";
import { isComputed, markAllComputedDirty } from "./computed-value";
import {
  beginSignalNotificationDeferral,
  endSignalNotificationDeferral,
  flushDeferredSignalNotifications,
  pendingSignalStoreContexts,
  resetSignalNotificationDeferral,
} from "./store/signal";
import type { Subscriber } from "../types";
import {
  STORE_GEN,
  STORE_SNAP,
  bumpStoreGen,
  STORE_QUIET,
  STORE_QUIET0,
} from "./store/store-meta";

// Track active batches globally
const batchStack: Array<{
  changes: Map<string, any>;
  sx: BatchStoreContext<any>;
}> = [];

/** Stores that mutated during the active outer batch (for peer catch-up). */
const storesMutatedInBatch = new Set<object>();

// Type for the store context with batching
export interface BatchStoreContext<T extends StoreState> {
  pc: ProxyContext<T> & {
    sc: SubscriptionContext<T>;
  };
  proxy: T & Store<T>;
}

/**
 * Reset batch state completely - used for testing only
 */
export function resetBatchState(): void {
  batchStack.length = 0;
  storesMutatedInBatch.clear();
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
 * Records a change to the current batch if batching is active.
 * Pass `sc` when the mutation is on a known store so peer catch-up can
 * distinguish "peer was written" from "peer subscriber only read a foreign key".
 */
export function recordBatchChange(
  key: string,
  value: any,
  sc?: object
): boolean {
  if (batchStack.length === 0) return false;

  batchStack[batchStack.length - 1].changes.set(key, value);
  if (sc) storesMutatedInBatch.add(sc);
  return true;
}

/**
 * Flush deferred signal notifications once and advance previousState.
 * Must run while deferral is still active so computed markDirty does not cascade.
 * Also delivers one shared snapshot to whole-store subscribers that nested-only
 * writes would otherwise miss (they are not registered on nested signals).
 */
function flushOuterBatchNotifications<T extends StoreState>(
  sx: BatchStoreContext<T>
): void {
  const { pc, proxy } = sx;
  const { sc, signals, ck } = pc;

  if (pc.ck.size > 0) {
    markAllComputedDirty(proxy, pc.ck);
  }

  // One notify wave for signal-deferred callbacks + whole-store catch-up.
  bumpStoreGen(sc);
  const previous = pc.pb.value;
  const current = getState_impl(signals, ck, proxy);
  sc[STORE_SNAP] = { current, previous };

  // Foreign stores whose trackingCallbacks are pending (cross-store batch writes).
  const pendingStores = pendingSignalStoreContexts();

  // Flush isolates subscriber errors then rethrows the first; catch that so
  // catch-up + endSignalNotificationDeferral still run, then rethrow.
  let notifyError: unknown;
  try {
    flushDeferredSignalNotifications();
  } catch (e) {
    notifyError = e;
  }

  // Nested-only mutations never queued store trackingCallbacks on root signals.
  // Deliver once to global / remaining subscribers, deduped by STORE_GEN.
  if (sc.active.size > 0) {
    const notified = new Set<Subscriber<T>>();
    const gen = sc[STORE_GEN];
    const run = (sub: Subscriber<T>) => {
      if (
        notified.has(sub) ||
        !sc.active.has(sub) ||
        sc.busy.has(sub)
      ) {
        return;
      }
      const callback = sc.cbs.get(sub);
      if (callback && (callback as any).__gen === gen) {
        notified.add(sub);
        return;
      }
      notified.add(sub);
      try {
        if (callback) {
          callback();
        } else if (typeof sub === "function") {
          sub(current, previous);
        }
      } catch (e) {
        if (notifyError === undefined) notifyError = e;
      }
    };
    sc.sd.forEach((_deps, sub) => run(sub));
    for (const sub of sc.globals) {
      run(sub);
    }
  }

  sc[STORE_SNAP] = null;
  // Close this store's wave, then catch up + close peer stores that were
  // written in this batch (pending signal flush and/or global-only subs).
  bumpStoreGen(sc);
  const peers = new Set<object>(pendingStores);
  for (const m of storesMutatedInBatch) peers.add(m);
  for (const other of peers) {
    if (other === sc) continue;
    const peer = other as SubscriptionContext<any>;
    peer[STORE_SNAP] = null;
    // Only catch up peer globals when that peer was actually written during
    // the batch. A peer subscriber that merely read a foreign key still lands
    // in pendingStores via __sc — notifying its globals would be spurious.
    if (storesMutatedInBatch.has(other) && peer.active.size > 0) {
      const peerPrev = peer.pb.value;
      const peerCur = getState_impl(peer.signals, peer.ck, peer.proxy);
      peer[STORE_SNAP] = { current: peerCur, previous: peerPrev };
      // Dep-tracked peer subscribers already ran in the signal flush. Only
      // catch up globals, and skip any that were delivered this wave.
      const peerGen = peer[STORE_GEN] ?? 0;
      for (const sub of peer.globals) {
        if (!peer.active.has(sub) || peer.busy.has(sub)) continue;
        const callback = peer.cbs.get(sub);
        if (callback && (callback as any).__gen === peerGen) {
          continue;
        }
        try {
          if (callback) callback();
          else if (typeof sub === "function") sub(peerCur, peerPrev);
        } catch (e) {
          if (notifyError === undefined) notifyError = e;
        }
      }
      peer[STORE_SNAP] = null;
      peer.pb.value = peerCur;
    }
    bumpStoreGen(peer);
  }
  storesMutatedInBatch.clear();
  endSignalNotificationDeferral();

  pc.pb.value = current;
  if (notifyError !== undefined) throw notifyError;
}

/**
 * Execute a function in a batched context, deferring subscriber notifications
 * until all changes are complete
 */
export function batch<T extends StoreState, R>(
  sx: BatchStoreContext<T>,
  fn: () => R,
  _batchName?: string
): R {
  const isOuterBatch = batchStack.length === 0;
  const { sc: context } = sx.pc;

  const prevQuiet = context[STORE_QUIET];

  // Start a new batch
  batchStack.push({
    changes: new Map(),
    sx,
  });

  context[STORE_QUIET] = true;

  if (isOuterBatch) {
    beginSignalNotificationDeferral();
  }

  let result!: R;
  let error: unknown;

  try {
    result = fn();

    // Inner batches: refresh computed values so subsequent reads see updates
    if (!isOuterBatch && sx.pc.ck.size > 0) {
      markAllComputedDirty(
        sx.proxy,
        sx.pc.ck
      );
    }
  } catch (e) {
    error = e;
  } finally {
    if (batchStack.length > 0) {
      const currentBatch = batchStack.pop()!;

      if (isOuterBatch) {
        if (currentBatch.changes.size > 0) {
          applyBatchedChanges(currentBatch.sx, currentBatch.changes);
        } else {
          // Nested-only writes: still flush deferred signal notifications once
          flushOuterBatchNotifications(currentBatch.sx);
        }
      } else if (currentBatch.changes.size > 0) {
        // Merge nested batch changes into the parent
        const parentBatch = batchStack[batchStack.length - 1];
        currentBatch.changes.forEach((value, key) => {
          parentBatch.changes.set(key, value);
        });
      }
    }

    // Restore quiet flag only on the outer batch
    if (isOuterBatch) {
      context[STORE_QUIET] = prevQuiet;
    }

    if (error !== undefined) {
      clearBatchStack();
      resetSignalNotificationDeferral();
      context[STORE_QUIET] = prevQuiet;
      throw error;
    }
  }

  return result;
}

/**
 * Begin a manual batch update sequence
 */
export function beginBatch<T extends StoreState>(
  sx: BatchStoreContext<T>,
  _batchName?: string
): void {
  const { sc: context } = sx.pc;

  if (batchStack.length === 0) {
    context[STORE_QUIET0] = context[STORE_QUIET];
    beginSignalNotificationDeferral();
  }

  context[STORE_QUIET] = true;

  batchStack.push({
    changes: new Map(),
    sx,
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
  const ctx = currentBatch.sx;
  const { sc: context } = ctx.pc;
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

  if (isOuter && context[STORE_QUIET0] !== undefined) {
    context[STORE_QUIET] = context[STORE_QUIET0];
    delete context[STORE_QUIET0];
  }
}

/**
 * Finish a batch: apply deferred settable computeds, then notify once.
 * Regular values and deletions were already applied during the batch for live reads.
 */
function applyBatchedChanges<T extends StoreState>(
  sx: BatchStoreContext<T>,
  changes: Map<string, any>
): void {
  const { pc, proxy } = sx;
  const { sc: context } = pc;

  const prevQuiet = context[STORE_QUIET];
  context[STORE_QUIET] = true;

  try {
    // Apply settable computed setters that were deferred during the batch.
    for (const [key, value] of changes.entries()) {
      if (!pc.ck.has(key)) continue;
      const computedDefinition = Reflect.get(proxy, key);
      if (
        isComputed(computedDefinition) &&
        typeof (computedDefinition as any).set === "function"
      ) {
        (computedDefinition as any).set.call(proxy, value);
      }
    }

    context[STORE_QUIET] = false;
    flushOuterBatchNotifications(sx);
  } finally {
    context[STORE_QUIET] = prevQuiet;
  }
}
