/**
 * Optional batch helpers (`jods/batch`).
 *
 * Import from `jods/batch` so apps that never batch pay 0 bytes on the main
 * `jods` entry. Core keeps only a tiny stack hook so writes still coalesce
 * when a batch is open.
 *
 * @example
 * ```ts
 * import { store } from "jods";
 * import { batch } from "jods/batch";
 *
 * const user = store({ name: "Ada", age: 36 });
 * batch(user, () => {
 *   user.name = "Grace";
 *   user.age = 40;
 * });
 * ```
 *
 * @packageDocumentation
 */

import type { Store, StoreState } from "../core/store";
import { getState_impl } from "../core/store/state";
import { isComputed, markAllComputedDirty } from "../core/computed-value";
import {
  beginSignalNotificationDeferral,
  endSignalNotificationDeferral,
  flushDeferredMarkDirtyCallbacks,
  flushDeferredSignalNotifications,
  resetSignalNotificationDeferral,
} from "../core/store/signal";
import type { Subscriber } from "../types";
import {
  STORE_CTX,
  STORE_GEN,
  STORE_SNAP,
  bumpStoreGen,
  STORE_QUIET,
  STORE_QUIET0,
} from "../core/store/store-meta";
import { isPlainObject } from "../core/store/traps/helpers";
import {
  batchStack,
  isBatchActive,
  type BatchStoreContext,
} from "../core/batch-hook";
import type { SubscriptionContext } from "../core/store/subscription";

export { isBatchActive };

function batchContext<T extends StoreState>(
  store: unknown
): BatchStoreContext<T> {
  const sc = (store as any)?.[STORE_CTX] as SubscriptionContext<T> | undefined; // sc: subscriptionContext
  if (!sc?.signals) {
    throw new TypeError("batch expects a jods store root");
  }
  return {
    pc: {
      signals: sc.signals,
      ck: sc.ck, // ck: definedComputedKeys
      sd: sc.sd, // sd: subscriberDeps
      pb: sc.pb, // pb: previousStateContainer
      inst: sc.proxy, // inst: storeInstance
      sc,
    },
    proxy: sc.proxy ?? (store as T & Store<T>),
  };
}

function detachBatchState(value: any, seen?: WeakMap<object, any>): any {
  if (!value || typeof value !== "object") return value;
  if (seen?.has(value)) return seen.get(value);
  const arr = Array.isArray(value);
  if (!arr && !isPlainObject(value)) return value;
  seen ||= new WeakMap();
  const copy: any = arr ? [] : Object.create(null);
  seen.set(value, copy);
  for (const key of Reflect.ownKeys(value)) {
    const desc = Object.getOwnPropertyDescriptor(value, key)!;
    if (!desc.get) copy[key as any] = detachBatchState(desc.value, seen);
  }
  return Object.setPrototypeOf(copy, Object.getPrototypeOf(value));
}

function mergeNestedBatch(
  child: (typeof batchStack)[number],
  parent: (typeof batchStack)[number]
): void {
  child.changes.forEach((value, key) => parent.changes.set(key, value));
}

function flushOuterBatchNotifications<T extends StoreState>(
  sx: BatchStoreContext<T> // sx: batchStoreContext
): void {
  const { pc, proxy } = sx;
  const { sc, signals, ck } = pc;

  flushDeferredMarkDirtyCallbacks();
  markAllComputedDirty(proxy, ck);

  bumpStoreGen(sc);
  const previous = pc.pb.value;
  const current = getState_impl(signals, ck, proxy);
  pc.pb.value = current;
  sc[STORE_SNAP] = { current, previous };

  try {
    flushDeferredSignalNotifications();
    if (sc.active.size) {
      const notified = new Set<Subscriber<T>>();
      const gen = sc[STORE_GEN];
      const run = (sub: Subscriber<T>) => {
        if (notified.has(sub) || !sc.active.has(sub)) return;
        const callback = sc.cbs.get(sub);
        notified.add(sub);
        if (callback) {
          if ((callback as any).__gen !== gen) callback(); // __gen: notify generation
        } else if (typeof sub === "function") sub(current, previous);
      };
      for (const sub of sc.globals) run(sub);
    }
  } finally {
    sc[STORE_SNAP] = null;
    endSignalNotificationDeferral();
  }
}

function applyBatchedChanges<T extends StoreState>(
  sx: BatchStoreContext<T>, // sx: batchStoreContext
  changes: Map<string, any>
): void {
  const { pc, proxy } = sx;
  const { sc: context } = pc;
  const prevQuiet = context[STORE_QUIET];
  context[STORE_QUIET] = true;

  try {
    for (const [key, value] of changes) {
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
    flushOuterBatchNotifications(sx);
  } finally {
    context[STORE_QUIET] = prevQuiet;
  }
}

/**
 * Run `fn` and coalesce store writes into one subscriber notification.
 * Nested batches merge into the parent. Throws rethrow after cleanup.
 * `batchName` is accepted for debugging labels and is currently unused.
 */
export function batch<T extends object, R>(
  store: Store<T>,
  fn: () => R,
  _batchName?: string
): R {
  const sx = batchContext<T & StoreState>(store); // sx: batchStoreContext
  const isOuterBatch = !batchStack.length;
  const { sc: context } = sx.pc;
  const prevQuiet = context[STORE_QUIET];

  // Detach before the batch is active so exotic previous-state reads cannot
  // record a no-op write or notify while the stack is already pushed.
  if (isOuterBatch) {
    sx.pc.pb.value = detachBatchState(sx.pc.pb.value);
  }

  batchStack.push({ changes: new Map(), sx });
  context[STORE_QUIET] = true;

  let result!: R;
  let error: unknown;

  try {
    if (isOuterBatch) {
      beginSignalNotificationDeferral();
    }
    result = fn();
    if (!isOuterBatch) markAllComputedDirty(sx.proxy, sx.pc.ck);
  } catch (e) {
    error = e;
  } finally {
    if (batchStack.length) {
      const currentBatch = batchStack.pop()!;
      if (isOuterBatch) {
        if (currentBatch.changes.size) {
          applyBatchedChanges(currentBatch.sx, currentBatch.changes);
        } else {
          context[STORE_QUIET] = false;
          flushOuterBatchNotifications(currentBatch.sx);
        }
      } else {
        mergeNestedBatch(currentBatch, batchStack[batchStack.length - 1]);
      }
    }

    if (isOuterBatch) context[STORE_QUIET] = prevQuiet;

    if (error !== undefined) {
      batchStack.length = 0;
      resetSignalNotificationDeferral();
      context[STORE_QUIET] = prevQuiet;
      context.pb.value = getState_impl(sx.pc.signals, sx.pc.ck, sx.proxy);
      throw error;
    }
  }

  return result;
}

/**
 * Start a manual batch. Pair with {@link commitBatch}.
 * `batchName` is accepted for debugging labels and is currently unused.
 */
export function beginBatch<T extends object>(
  store: Store<T>,
  _batchName?: string
): void {
  const sx = batchContext<T & StoreState>(store); // sx: batchStoreContext
  const { sc: context } = sx.pc;
  if (!batchStack.length) {
    sx.pc.pb.value = detachBatchState(sx.pc.pb.value);
    context[STORE_QUIET0] = context[STORE_QUIET];
    beginSignalNotificationDeferral();
  }
  context[STORE_QUIET] = true;
  batchStack.push({ changes: new Map(), sx });
}

/** Commit the innermost open batch and notify once at the outer commit. */
export function commitBatch(): void {
  if (!batchStack.length) return;

  const currentBatch = batchStack.pop()!;
  const ctx = currentBatch.sx;
  const { sc: context } = ctx.pc;

  if (batchStack.length) {
    mergeNestedBatch(currentBatch, batchStack[batchStack.length - 1]);
    return;
  }

  if (currentBatch.changes.size) {
    applyBatchedChanges(ctx, currentBatch.changes);
  } else {
    context[STORE_QUIET] = false;
    flushOuterBatchNotifications(ctx);
  }

  if (context[STORE_QUIET0] !== undefined) {
    context[STORE_QUIET] = context[STORE_QUIET0];
    delete context[STORE_QUIET0];
  }
}
