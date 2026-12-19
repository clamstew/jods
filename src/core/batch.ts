import type { Store, StoreState } from "./store";
import { ProxyContext } from "./store/types";
import { SubscriptionContext } from "./store/subscription";
import { getState_impl } from "./store/state";
import { isComputed, markAllComputedDirty } from "./computed-value";
import {
  beginSignalNotificationDeferral,
  endSignalNotificationDeferral,
  flushDeferredMarkDirtyCallbacks,
  flushDeferredSignalNotifications,
  resetSignalNotificationDeferral,
} from "./store/signal";
import type { Subscriber } from "../types";
import { STORE_GEN, STORE_SNAP, bumpStoreGen, STORE_QUIET, STORE_QUIET0 } from "./store/store-meta";
import { isPlainObject } from "./store/traps/helpers";

// Track active batches globally
const batchStack: Array<{
  changes: Map<string, any>;
  sx: BatchStoreContext<any>;
  /** Root keys dirtied by nested writes during this batch (#90 review). */
  nestedRoots?: Set<string>;
}> = [];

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
  resetSignalNotificationDeferral();
}

/**
 * Determines if batching is currently active (any store).
 * Prefer {@link isBatchingStore} for write/notify paths so a batch on
 * store A does not suppress notifications for store B.
 */
export function isBatchActive(): boolean {
  return batchStack.length > 0;
}

function detachBatchState(value: any, seen?: WeakMap<object, any>): any {
  if (!value || typeof value !== "object") return value;
  const hit = seen?.get(value);
  if (hit) return hit;
  const arr = Array.isArray(value);
  if (!arr && !isPlainObject(value)) return value;
  seen ||= new WeakMap();
  const proto = Object.getPrototypeOf(value);
  const copy: any = arr ? [] : {};
  Object.setPrototypeOf(copy, null);
  seen.set(value, copy);
  Reflect.ownKeys(value).forEach((key) => {
    const desc = Object.getOwnPropertyDescriptor(value, key)!;
    if (!desc.get) copy[key] = detachBatchState(desc.value, seen);
  });
  return Object.setPrototypeOf(copy, proto);
}

/**
 * True when `sc` belongs to a store that currently has an open batch.
 * Cross-store writes inside another store's batch must not use this.
 */
export function isBatchingStore(sc: object): boolean {
  for (let i = 0; i < batchStack.length; i++) {
    if (batchStack[i].sx.pc.sc === sc) return true;
  }
  return false;
}

/** Record a nested-write root key on the open batch for this store (if any). */
export function recordBatchNestedRoot(sc: object, rootKey: string): void {
  for (let i = batchStack.length - 1; i >= 0; i--) {
    if (batchStack[i].sx.pc.sc === sc) {
      const entry = batchStack[i];
      (entry.nestedRoots || (entry.nestedRoots = new Set())).add(rootKey);
      return;
    }
  }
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
export function recordBatchChange(key: string, value: any): void {
  if (batchStack.length)
    batchStack[batchStack.length - 1].changes.set(key, value);
}

/**
 * Flush deferred signal notifications once and advance previousState.
 *
 * Two phases while deferral is still active:
 * 1. Run deferred markDirty callbacks so computeds flip dirty (and queue their
 *    store subscribers) before the snapshot is built.
 * 2. Build one shared snapshot, then notify store trackingCallbacks once —
 *    including computed-only subscribers that live on computed.subscribers,
 *    not root signals — plus nested-root / global catch-up.
 */
function flushOuterBatchNotifications<T extends StoreState>(
  sx: BatchStoreContext<T>,
  nestedRoots?: Set<string>
): void {
  const { pc, proxy } = sx;
  const { sc, signals, ck } = pc;

  // Phase 1: flip dirty bits + queue computed-only store subscribers.
  flushDeferredMarkDirtyCallbacks();

  if (pc.ck.size > 0) {
    markAllComputedDirty(proxy, pc.ck);
  }

  // One notify wave for signal-deferred callbacks + whole-store catch-up.
  bumpStoreGen(sc);
  const previous = pc.pb.value;
  const current = getState_impl(signals, ck, proxy);
  // Advance pb before delivery; keep stored base private from subscribers.
  pc.pb.value = current;
  const delivered = { ...(current as object) } as T;
  sc[STORE_SNAP] = { current: delivered, previous };

  try {
    // Phase 2: store trackingCallbacks (plain-key + computed-queued) once.
    flushDeferredSignalNotifications();

    // Nested-only mutations never queued store trackingCallbacks on root signals.
    // Notify globals + dep-tracked subscribers whose deps intersect nested roots
    // dirtied during the batch — not every sd entry (that re-notified unrelated
    // key trackers after plain batched writes). Computed-only subscribers are
    // already covered by phase 1→2 above.
    if (sc.active.size > 0) {
      const notified = new Set<Subscriber<T>>();
      const gen = sc[STORE_GEN];
      const run = (sub: Subscriber<T>) => {
        if (notified.has(sub) || !sc.active.has(sub)) {
          return;
        }
        const callback = sc.cbs.get(sub);
        if (callback && (callback as any).__gen === gen) {
          notified.add(sub);
          return;
        }
        notified.add(sub);
        if (callback) {
          callback();
        } else if (typeof sub === "function") {
          sub(delivered, previous);
        }
      };
      if (nestedRoots && nestedRoots.size > 0) {
        sc.sd.forEach((deps, sub) => {
          for (const k of nestedRoots) {
            if (deps.has(k)) {
              run(sub);
              break;
            }
          }
        });
      }
      for (const sub of sc.globals) {
        run(sub);
      }
    }
  } finally {
    sc[STORE_SNAP] = null;
    endSignalNotificationDeferral();
  }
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

  let result!: R;
  let error: unknown;

  try {
    if (isOuterBatch) {
      beginSignalNotificationDeferral();
      sx.pc.pb.value = detachBatchState(sx.pc.pb.value);
    }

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
          applyBatchedChanges(
            currentBatch.sx,
            currentBatch.changes,
            currentBatch.nestedRoots
          );
        } else {
          // Plain / nested-only writes apply live and skip the changes Map (#90).
          // Clear quiet before flush so a subscriber clamp can re-notify, matching main.
          context[STORE_QUIET] = false;
          flushOuterBatchNotifications(
            currentBatch.sx,
            currentBatch.nestedRoots
          );
        }
      } else {
        // Merge nested batch into the parent
        const parentBatch = batchStack[batchStack.length - 1];
        if (currentBatch.changes.size > 0) {
          currentBatch.changes.forEach((value, key) => {
            parentBatch.changes.set(key, value);
          });
        }
        if (currentBatch.nestedRoots) {
          const roots =
            parentBatch.nestedRoots ||
            (parentBatch.nestedRoots = new Set());
          currentBatch.nestedRoots.forEach((k) => roots.add(k));
        }
      }
    }

    // Restore quiet flag only on the outer batch
    if (isOuterBatch) {
      context[STORE_QUIET] = prevQuiet;
    }

    if (error !== undefined) {
      batchStack.length = 0;
      resetSignalNotificationDeferral();
      context[STORE_QUIET] = prevQuiet;
      // Shallow COW notify reads pb. A thrown batch must not leave it stale.
      context.pb.value = getState_impl(sx.pc.signals, sx.pc.ck, sx.proxy);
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
    sx.pc.pb.value = detachBatchState(sx.pc.pb.value);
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

  if (!isOuter) {
    // Merge into the parent manual batch (same as nested store.batch)
    const parentBatch = batchStack[batchStack.length - 1];
    if (currentBatch.changes.size > 0) {
      currentBatch.changes.forEach((value, key) => {
        parentBatch.changes.set(key, value);
      });
    }
    if (currentBatch.nestedRoots) {
      const roots =
        parentBatch.nestedRoots || (parentBatch.nestedRoots = new Set());
      currentBatch.nestedRoots.forEach((k) => roots.add(k));
    }
    return;
  }

  if (currentBatch.changes.size > 0) {
    applyBatchedChanges(ctx, currentBatch.changes, currentBatch.nestedRoots);
  } else {
    // Clear quiet before flush so a subscriber clamp can re-notify, matching main.
    context[STORE_QUIET] = false;
    flushOuterBatchNotifications(ctx, currentBatch.nestedRoots);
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
  changes: Map<string, any>,
  nestedRoots?: Set<string>
): void {
  const { pc, proxy } = sx;
  const { sc: context } = pc;

  const prevQuiet = context[STORE_QUIET];
  context[STORE_QUIET] = true;

  try {
    // Apply settable computed setters that were deferred during the batch.
    // Read the definition from the signal (kept in sync on computed replace) —
    // Reflect.get on the proxy would evaluate the computed and return a plain value.
    for (const [key, value] of changes.entries()) {
      if (!pc.ck.has(key)) continue;
      const computedDefinition = pc.signals.get(key)?.[0]();
      if (
        isComputed(computedDefinition) &&
        typeof (computedDefinition as any).set === "function"
      ) {
        (computedDefinition as any).set.call(proxy, value);
      }
    }

    context[STORE_QUIET] = false;
    flushOuterBatchNotifications(sx, nestedRoots);
  } finally {
    context[STORE_QUIET] = prevQuiet;
  }
}
