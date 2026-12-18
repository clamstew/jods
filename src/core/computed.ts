import { ComputeFunction } from "../types";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
  isSignalNotificationDeferred,
  flagPendingComputedSubscriber,
  flushPendingComputedSubscribers,
  queuePendingSignalCallback,
} from "./store/signal";
import {
  COMPUTED_SYMBOL,
  isComputed,
  type ComputedValue,
} from "./computed-value";

export {
  COMPUTED_SYMBOL,
  isComputed,
  markAllComputedDirty,
  type ComputedValue,
} from "./computed-value";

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
  typeof globalThis !== "undefined"
    ? globalThis
    : typeof window !== "undefined"
      ? window
      : undefined;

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
  if (subs && subs.size > 0) {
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
  (subscribers as any)._c = 1;

  const markDirty = () => {
    // True A↔B cycles re-enter while still dirty. After a subscriber recomputes
    // (isDirty cleared), allow markDirty to run again so later writes refresh.
    if (dirtyCascadeDepth && isDirty) return;
    dirtyCascadeDepth++;
    try {
      isDirty = true;

      if (subscribers.size === 0) return;

      // During store.batch, signal writes are deferred. Flip dirty and queue
      // computed.subscribers for the batch's second notify phase — they are not
      // registered on root signals, so a plain deferred write would otherwise
      // miss computed-only store subscribers (#97 regression).
      if (isSignalNotificationDeferred()) {
        for (const subscriber of subscribers) {
          if ((subscriber as any)._j) {
            flagPendingComputedSubscriber(subscriber);
            continue;
          }
          queuePendingSignalCallback(subscriber);
        }
        return;
      }

      // Mid-batch / array syncSignals deferral: cascade only branded markDirty
      // (`__m`). Store trackers (`._j`) are always flagged onto the shared
      // pending set so every notify wave / deferred flush can paint them —
      // including cross-store subscribers the writing store's cbs map misses.
      const deferred = isSignalNotificationDeferred();
      // Snapshot: retrack during a sync cascade must not re-queue the same
      // entry into a live Set.forEach (infinite loop).
      for (const subscriber of [...subscribers]) {
        if ((subscriber as any)._j) {
          flagPendingComputedSubscriber(subscriber);
          continue;
        }
        if (deferred && !(subscriber as any).__m) continue;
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
  (markDirty as any).__m = 1;

  const getter = function (this: any, inst?: S) {
    // Prefer an explicit `this` (store property access). Unbound calls land on
    // the global root — fall back to the passed instance or last known store.
    const context =
      this !== undefined && this !== GLOBAL_ROOT
        ? this
        : inst || storeRef;

    if (context && typeof context === "object") {
      storeRef = context;
    }

    if (lastThisContext !== context) {
      isDirty = true;
      lastThisContext = context;
    }

    const currentOuterSubscriber = getCurrentSubscriber();
    if (currentOuterSubscriber) {
      subscribers.add(currentOuterSubscriber);
      // Store trackers (`._j`) also land in `._fx` so retrack/unsubscribe
      // detach when the subscriber stops reading this computed.
      if ((currentOuterSubscriber as any)._j) {
        const fx = ((currentOuterSubscriber as any)._fx ||
          ((currentOuterSubscriber as any)._fx = new Set())) as Set<
          Set<() => void>
        >;
        fx.add(subscribers);
      }
    }

    if (isDirty) {
      let recomputeLoopCounter = 0;
      const MAX_RECOMPUTE_LOOPS = 5;

      while (isDirty && recomputeLoopCounter < MAX_RECOMPUTE_LOOPS) {
        recomputeLoopCounter++;
        isDirty = false;
        (markDirty as any).__g = 0;

        const prevInnerSubscriber = getCurrentSubscriber();
        setCurrentSubscriber(markDirty);

        try {
          cachedValue = fn.call(context);
        } finally {
          setCurrentSubscriber(prevInnerSubscriber);
        }
      }
      // Reading an absent store key during recompute sets `__miss` on markDirty
      // (see getTrap). Stay dirty so a later re-add of that key re-pulls and
      // re-subscribes markDirty to the new signal.
      if ((markDirty as any).__miss) {
        (markDirty as any).__miss = 0;
        isDirty = true;
      }
    }

    return cachedValue;
  };

  (getter as any).subscribers = subscribers;
  (getter as any).markDirty = markDirty;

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
