import type { SubscriptionContext } from "./store/subscription";
import { resetSignalNotificationDeferral } from "./store/signal";

type BatchFrame = {
  changes: Map<string, any>;
  sc: SubscriptionContext<any>; // sc: subscriptionContext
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
