import type { Store, StoreState, ProxyContext } from "./store/types";
import type { SubscriptionContext } from "./store/subscription";
import { resetSignalNotificationDeferral } from "./store/signal";

export interface BatchStoreContext<T extends StoreState> {
  pc: ProxyContext<T> & { sc: SubscriptionContext<T> }; // pc: proxyContext; sc: subscriptionContext
  proxy: T & Store<T>;
}

type BatchFrame = {
  changes: Map<string, any>;
  sx: BatchStoreContext<any>; // sx: batchStoreContext
};

const BATCH_HOOK = /*#__PURE__*/ Symbol.for("jods.bh"); // bh: batchHook

/** Shared ESM/CJS batch stack. Initialized once on globalThis. */
export const batchStack: BatchFrame[] = (
  (globalThis as any)[BATCH_HOOK] ??= { batchStack: [] }
).batchStack;

export function resetBatchState(): void {
  batchStack.length = 0;
  resetSignalNotificationDeferral();
}

export function isBatchActive(): boolean {
  return !!batchStack.length;
}

export function isBatchingStore(sc: object): boolean { // sc: subscriptionContext
  for (let i = batchStack.length; i--; )
    if (batchStack[i].sx.pc.sc === sc) return true;
  return false;
}

export function recordBatchChange(sc: object, key: string, value: any): void { // sc: subscriptionContext
  for (let i = batchStack.length; i--; )
    if (batchStack[i].sx.pc.sc === sc)
      return void batchStack[i].changes.set(key, value);
}
