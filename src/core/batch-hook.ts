import type { Store, StoreState, ProxyContext } from "./store/types";
import type { SubscriptionContext } from "./store/subscription";
import { resetSignalNotificationDeferral } from "./store/signal";

export interface BatchStoreContext<T extends StoreState> {
  pc: ProxyContext<T> & { sc: SubscriptionContext<T> }; // pc: proxyContext; sc: subscriptionContext
  proxy: T & Store<T>;
}

export const batchStack: Array<{
  changes: Map<string, any>;
  sx: BatchStoreContext<any>; // sx: batchStoreContext
}> = [];

export function resetBatchState(): void {
  batchStack.length = 0;
  resetSignalNotificationDeferral();
}

export function isBatchActive(): boolean {
  return !!batchStack.length;
}

export function isBatchingStore(sc: object): boolean { // sc: subscriptionContext
  return batchStack.some((b) => b.sx.pc.sc === sc);
}

export function recordBatchChange(key: string, value: any): void {
  if (batchStack.length) batchStack[batchStack.length - 1].changes.set(key, value);
}
