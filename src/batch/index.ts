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
import { markAllComputedDirty } from "../core/computed-value";
import {
  beginSignalNotificationDeferral,
  endSignalNotificationDeferral,
  callReaders,
  flagPendingComputedSubscriber,
  flushPendingComputedSubscribers,
  beginStoreQueues,
  endStoreQueues,
} from "../core/store/signal";
import {
  STORE_CTX,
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
import {
  queueStoreTrackersForKey,
  type SubscriptionContext,
} from "../core/store/subscription";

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

/**
 * Keep the state in `box[key]` as it is now. Nested writes change raw objects
 * in place, so it gets its own copy before the first one. Root-key writes only
 * swap signal values, so a batch without nested writes never copies the store.
 * Returns the function that ends this; it returns false if a copy was made.
 */
function keepState(sc: SubscriptionContext<any>, box: any, key: string) { // sc: subscriptionContext
  // They do not end in order: a subscriber can leave a beginBatch() open.
  const kept: Set<() => void> = ((sc as any).bk ||= new Set()); // bk: batch states kept
  const copy = () => {
    end();
    box[key] = detachBatchState(box[key]);
  };
  const end = () => {
    const pending = kept.delete(copy);
    if (!kept.size) sc.bd = undefined; // bd: batchDetach
    return pending;
  };
  kept.add(copy);
  sc.bd = () => kept.forEach((run) => run()); // bd: batchDetach
  return end;
}

type Frame = (typeof batchStack)[number];

function frameFor(sc: object) { // sc: subscriptionContext
  for (let i = batchStack.length; i--; )
    if (batchStack[i].sx.pc.sc === sc) return batchStack[i];
}

function openQueues(sc: SubscriptionContext<any>): void { // sc: subscriptionContext
  beginStoreQueues(sc);
  beginSignalNotificationDeferral();
  sc[STORE_QUIET] = true;
  (sc as any).bq.u = keepState(sc, sc.pb, "value"); // bq: batchQueues; u: undo
}

function openFrame(sx: BatchStoreContext<any>): Frame { // sx: batchStoreContext
  if (!frameFor(sx.pc.sc)) openQueues(sx.pc.sc); // sc: subscriptionContext
  const frame = { changes: new Map(), sx };
  batchStack.push(frame);
  return frame;
}

function finishFrame(frame: Frame, outer?: boolean): void {
  const { sc, signals, ck, pb } = frame.sx.pc; // sc: subscriptionContext
  // Inside a parent batch of this store, the parent delivers.
  const parent = !outer && frameFor(sc);
  if (parent) {
    frame.changes.forEach((value, key) => parent.changes.set(key, value));
    return;
  }

  // Every subscriber runs. The first error is thrown after that.
  let firstError: unknown;
  const attempt = (work: () => void) => {
    try {
      work();
    } catch (e) {
      firstError ??= e;
    }
  };

  if (frame.changes.size) {
    // Back on the stack, so what the setters write queues with the rest.
    batchStack.push(frame);
    for (const [key, value] of frame.changes) {
      const definition: any = signals.get(key)?.[0]();
      if (typeof definition?.set !== "function") continue;
      attempt(() => definition.set.call(sc.proxy, value));
      queueStoreTrackersForKey(sc, key);
    }
    batchStack.splice(batchStack.lastIndexOf(frame), 1);
  }

  sc[STORE_QUIET] = false;
  bumpStoreGen(sc); // before computeds run again: one may read json(store)
  markAllComputedDirty(sc.proxy, ck);

  // Close the queues before anyone runs: a subscriber that writes now starts
  // an ordinary notify. Unless `fn` left a beginBatch() open: then these writes
  // too wait for its commitBatch().
  const queues = (sc as any).bq; // bq: batchQueues
  const shared = queues.u(); // u: undo
  endSignalNotificationDeferral();
  endStoreQueues(sc);
  if (frameFor(sc)) openQueues(sc);

  const previous = pb.value;
  const current = getState_impl(signals, ck, sc.proxy);
  pb.value = current;
  const close = sc.ow!(sc, current, previous);
  // Subscribers may write too, and later ones still need `previous`. After a
  // nested write in the batch it is a copy already.
  const undo =
    (shared || ck.size) && keepState(sc, sc[STORE_SNAP], "previous");
  try {
    const readerError = callReaders(queues.p); // p: readers and trackers
    firstError ??= readerError;
    for (const sub of sc.globals) {
      const callback = sc.cbs.get(sub);
      if (callback) flagPendingComputedSubscriber(callback);
    }
    const error = flushPendingComputedSubscribers();
    firstError ??= error;
  } finally {
    if (undo) undo();
    close();
  }
  if (firstError !== undefined) throw firstError;
}

/**
 * Run `fn` and coalesce store writes into one subscriber notification.
 * Nested batches merge into the parent. Throws rethrow after cleanup.
 * Nested throws unwind only that batch's frames.
 * `batchName` is accepted for debugging labels and is currently unused.
 */
export function batch<T extends object, R>(
  store: Store<T>,
  fn: () => R,
  _batchName?: string
): R {
  const sx = batchContext<T & StoreState>(store); // sx: batchStoreContext
  const { sc: context } = sx.pc;
  const isOuterBatch = !frameFor(context);
  const prevQuiet = context[STORE_QUIET];
  const depth = batchStack.length;
  const frame = openFrame(sx);

  let result!: R;
  let error: unknown;
  try {
    result = fn();
    if (!isOuterBatch) markAllComputedDirty(sx.proxy, sx.pc.ck);
  } catch (e) {
    error = e;
    // Unwind what `fn` opened on this store and did not commit.
    for (let i = batchStack.length; --i > depth; )
      if (batchStack[i].sx.pc.sc === context) batchStack.splice(i, 1);
  }

  const i = batchStack.lastIndexOf(frame);
  if (i >= 0) {
    batchStack.splice(i, 1);
    try {
      finishFrame(frame, isOuterBatch);
    } catch (e) {
      error ??= e;
    }
  }
  if (isOuterBatch && !frameFor(context)) context[STORE_QUIET] = prevQuiet;
  if (error !== undefined) throw error;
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
  if (!frameFor(context)) context[STORE_QUIET0] = context[STORE_QUIET];
  openFrame(sx);
}

/** Commit the innermost open batch and notify once at the outer commit. */
export function commitBatch(): void {
  if (!batchStack.length) return;

  const currentBatch = batchStack.pop()!;
  const ctx = currentBatch.sx;
  const { sc: context } = ctx.pc;
  if (frameFor(context)) return finishFrame(currentBatch);

  try {
    finishFrame(currentBatch);
  } finally {
    if (context[STORE_QUIET0] !== undefined) {
      context[STORE_QUIET] = context[STORE_QUIET0];
      delete context[STORE_QUIET0];
    }
  }
}
