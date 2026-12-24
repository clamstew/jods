import type { SubscriptionContext } from "./store/subscription";
import { resetSignalNotificationDeferral } from "./store/signal";

type BatchFrame = {
  changes: Map<string, any>;
  sc: SubscriptionContext<any>; // sc: subscriptionContext
};

// Every jods on the page shares this stack, also other versions of it. When the
// shape of a frame changes, change this name too: jods up to 4.5 reads `sx` from
// the frames at "jods.bh" and throws when it is missing.
const BATCH_HOOK = /*#__PURE__*/ Symbol.for("jods.bh2"); // bh2: batchHook, second shape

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
