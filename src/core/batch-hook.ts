import type { SubscriptionContext } from "./store/subscription";
import { resetSignalNotificationDeferral } from "./store/signal";

type BatchFrame = {
  changes: Map<string, any>;
  /** sx: batchStoreContext; pc: proxyContext; sc: subscriptionContext. Shaped as in jods 4.5, see below. */
  sx: {
    pc: SubscriptionContext<any> & { sc: SubscriptionContext<any> };
    proxy: any;
  };
};

// Every jods on the page shares this stack, also other versions of it. jods up to
// 4.5 finds the store of a frame at `sx.pc.sc`. Keep that path as long as the
// name stays "jods.bh": without it, a batch() of one version breaks the other.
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
