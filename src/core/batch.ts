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

const batchStack: Array<{
  changes: Map<string, any>;
  sx: BatchStoreContext<any>;
}> = [];

export interface BatchStoreContext<T extends StoreState> {
  pc: ProxyContext<T> & { sc: SubscriptionContext<T> };
  proxy: T & Store<T>;
}

export function resetBatchState(): void {
  batchStack.length = 0;
  resetSignalNotificationDeferral();
}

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
  for (const key of Reflect.ownKeys(value)) {
    const desc = Object.getOwnPropertyDescriptor(value, key)!;
    if (!desc.get) copy[key as any] = detachBatchState(desc.value, seen);
  }
  return Object.setPrototypeOf(copy, proto);
}

export function isBatchingStore(sc: object): boolean {
  for (let i = batchStack.length; i--; ) {
    if (batchStack[i].sx.pc.sc === sc) return true;
  }
  return false;
}

function mergeNestedBatch(
  child: (typeof batchStack)[number],
  parent: (typeof batchStack)[number]
): void {
  child.changes.forEach((value, key) => parent.changes.set(key, value));
}

export function recordBatchChange(key: string, value: any): void {
  if (batchStack.length) batchStack[batchStack.length - 1].changes.set(key, value);
}

function flushOuterBatchNotifications<T extends StoreState>(
  sx: BatchStoreContext<T>
): void {
  const { pc, proxy } = sx;
  const { sc, signals, ck } = pc;

  flushDeferredMarkDirtyCallbacks();
  if (ck.size) markAllComputedDirty(proxy, ck);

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
          if ((callback as any).__gen !== gen) callback();
        } else if (typeof sub === "function") sub(current, previous);
      };
      for (const sub of sc.globals) run(sub);
    }
  } finally {
    sc[STORE_SNAP] = null;
    endSignalNotificationDeferral();
  }
}

export function batch<T extends StoreState, R>(
  sx: BatchStoreContext<T>,
  fn: () => R
): R {
  const isOuterBatch = batchStack.length === 0;
  const { sc: context } = sx.pc;
  const prevQuiet = context[STORE_QUIET];

  batchStack.push({ changes: new Map(), sx });
  context[STORE_QUIET] = true;

  let result!: R;
  let error: unknown;

  try {
    if (isOuterBatch) {
      beginSignalNotificationDeferral();
      sx.pc.pb.value = detachBatchState(sx.pc.pb.value);
    }
    result = fn();
    if (!isOuterBatch && sx.pc.ck.size) markAllComputedDirty(sx.proxy, sx.pc.ck);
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

export function beginBatch<T extends StoreState>(sx: BatchStoreContext<T>): void {
  const { sc: context } = sx.pc;
  if (!batchStack.length) {
    sx.pc.pb.value = detachBatchState(sx.pc.pb.value);
    context[STORE_QUIET0] = context[STORE_QUIET];
    beginSignalNotificationDeferral();
  }
  context[STORE_QUIET] = true;
  batchStack.push({ changes: new Map(), sx });
}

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

function applyBatchedChanges<T extends StoreState>(
  sx: BatchStoreContext<T>,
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
