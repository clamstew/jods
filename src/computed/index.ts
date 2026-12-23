import { ComputeFunction } from "../types";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
  isStoreNotificationDeferred,
  flagPendingComputedSubscriber,
  flushPendingComputedSubscribers,
  queuePendingCallback,
} from "../core/store/signal";
import { pruneIdleTombstones } from "../core/store/traps/helpers";
import {
  COMPUTED_SYMBOL,
  isComputed,
  type ComputedValue,
} from "../core/computed-value";

export {
  COMPUTED_SYMBOL,
  isComputed,
  markAllComputedDirty,
  type ComputedValue,
} from "../core/computed-value";

/**
 * Symbol for accessing isDirty flag on computed
 */
export const COMPUTED_IS_DIRTY = /*#__PURE__*/ Symbol();

/**
 * Root global object used to detect unbound `this` in the computed getter.
 * Resolved once at module load so hot paths avoid repeated `typeof window`
 * checks (from #73 — keep production `computed` free of debug noise).
 */
const GLOBAL_ROOT: object | undefined =
  typeof globalThis !== "undefined" ? globalThis : undefined;

/** Guard synchronous markDirty cascades against A↔B cycles. */
let dirtyCascadeDepth = 0;

/**
 * Marks a computed property as dirty to force reevaluation on next access
 */
export function markComputedDirty(computed: ComputedValue<any, any>): void {
  if (!isComputed(computed)) return;

  if (typeof computed.markDirty === "function") {
    computed.markDirty();
    // Direct API call is outside a store notify wave — flush store trackers
    // flagged via `.__pc` so they are not left for a later unrelated write.
    flushPendingComputedSubscribers();
    return;
  }

  (computed as any)[COMPUTED_IS_DIRTY] = true;
  const subs = (computed as any).subscribers as Set<() => void> | undefined;
  if (subs?.size) {
    for (const subscriber of subs) {
      try {
        subscriber();
      } catch {
        // Ignore subscriber errors while marking dirty
      }
    }
  }
}

/**
 * Creates a computed property that will recalculate its value
 * only when accessed and any of its dependencies have changed
 *
 * @param fn - The function to compute the value
 * @returns A function that returns the computed value
 */
export function computed<T, S = any>(
  fn: ComputeFunction<T>
): ComputedValue<T, S> {
  // Cache for memoization
  let cachedValue: T;
  let isDirty = true;
  let lastThisContext: any = undefined;
  let storeRef: any = undefined;

  const subscribers = new Set<() => void>();
  // Tag so subscribe retrack can tell computed fx apart from foreign-store fx.
  (subscribers as any)._c = 1; // _c: computed subscriber-set tag

  const markDirty = () => {
    // True A↔B cycles re-enter while still dirty. After a subscriber recomputes
    // (isDirty cleared), allow markDirty to run again so later writes refresh.
    if (dirtyCascadeDepth && isDirty) return;
    dirtyCascadeDepth++;
    try {
      isDirty = true;

      if (!subscribers.size) return;

      // During jods/batch, queue store trackers (`._j`) for the flush phase:
      // they are not on root signals. Still cascade branded markDirty (`__m`)
      // so chained computeds stay fresh for mid-batch reads.
      const deferred = isStoreNotificationDeferred();
      // Snapshot: retrack during a sync cascade must not re-queue the same
      // entry into a live Set.forEach (infinite loop).
      for (const subscriber of [...subscribers]) {
        if ((subscriber as any)._j) { // _j: jods store tracker
          if (deferred) queuePendingCallback(subscriber);
          else flagPendingComputedSubscriber(subscriber);
          continue;
        }
        if (deferred && !(subscriber as any).__m) { // __m: markDirty brand
          queuePendingCallback(subscriber);
          continue;
        }
        try {
          subscriber();
        } catch {
          // Ignore subscriber errors
        }
      }
    } finally {
      dirtyCascadeDepth--;
    }
  };
  (markDirty as any).__m = 1; // __m: markDirty brand
  const tombstones = ((markDirty as any).tk = new Set<any>()); // tk: tombstones held
  (markDirty as any).cs = subscribers; // cs: computed subscribers

  const getter = function (this: any, inst?: S) {
    // Prefer an explicit `this` (store property access). Unbound calls land on
    // the global root — fall back to the passed instance or last known store.
    const context =
      this !== undefined && this !== GLOBAL_ROOT ? this : inst || storeRef;

    if (context !== lastThisContext) {
      if (context && typeof context === "object") storeRef = context;
      isDirty = true;
      lastThisContext = context;
    }

    const currentOuterSubscriber = getCurrentSubscriber();
    if (currentOuterSubscriber) {
      subscribers.add(currentOuterSubscriber);
      // Store trackers (`._j`) also land in `._fx` so retrack/unsubscribe
      // detach when the subscriber stops reading this computed.
      if ((currentOuterSubscriber as any)._j) { // _j: jods store tracker
        const sub = currentOuterSubscriber as any;
        (sub._fx || (sub._fx = new Set())).add(subscribers); // _fx: foreign subscription sets
      }
    }

    // Hot path: cached hit (#91).
    if (!isDirty) {
      return cachedValue;
    }

    let recomputeLoopCounter = 0;
    while (isDirty && recomputeLoopCounter < 5) {
      recomputeLoopCounter++;
      isDirty = false;
      (markDirty as any).__g = 0; // __g: global dependency flag

      // Let go of deleted keys, so ones it no longer reads do not pile up.
      for (const read of tombstones) {
        read.subscribers.delete(markDirty);
        // sc: subscriptionContext; __del: tombstone, [key]
        if (read.__del) pruneIdleTombstones(read.sc, read.__del);
      }
      tombstones.clear();

      setCurrentSubscriber(markDirty);

      try {
        cachedValue = fn.call(context);
      } finally {
        setCurrentSubscriber(currentOuterSubscriber);
      }
    }

    return cachedValue;
  };

  (getter as any).subscribers = subscribers;
  (getter as any).markDirty = markDirty;
  (getter as any).fn = fn; // fn: source, to make an independent copy

  Object.defineProperty(getter, COMPUTED_IS_DIRTY, {
    get: () => isDirty,
    set: (value: boolean) => {
      isDirty = value;
    },
    enumerable: false,
    configurable: true,
  });

  Object.defineProperty(getter, COMPUTED_SYMBOL, {
    value: true,
    writable: false,
    enumerable: false,
    configurable: false,
  });

  return getter as ComputedValue<T, S>;
}
