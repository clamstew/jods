import { ComputeFunction } from "../types";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
  isSignalNotificationDeferred,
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
export const COMPUTED_IS_DIRTY = Symbol();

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

/** Guard synchronous mid-batch markDirty cascades against A↔B cycles. */
let dirtyCascadeDepth = 0;
const dirtyCascadeSeen = new Set<object>();

/**
 * Marks a computed property as dirty to force reevaluation on next access
 */
export function markComputedDirty(computed: ComputedValue<any, any>): void {
  if (!isComputed(computed)) return;

  if (typeof computed.markDirty === "function") {
    computed.markDirty();
    return;
  }

  (computed as any)[COMPUTED_IS_DIRTY] = true;
  const subs = (computed as any).subscribers as Set<() => void> | undefined;
  if (subs && subs.size > 0) {
    [...subs].forEach((subscriber) => {
      try {
        subscriber();
      } catch {
        // Ignore subscriber errors while marking dirty
      }
    });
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

  const markDirty = () => {
    // True A↔B cycles re-enter while still dirty. After a subscriber recomputes
    // (isDirty cleared), allow markDirty to run again so later writes refresh.
    if (dirtyCascadeSeen.has(markDirty) && isDirty) return;
    dirtyCascadeSeen.add(markDirty);
    dirtyCascadeDepth++;
    try {
      isDirty = true;

      if (subscribers.size === 0) return;

      // Mid-batch: cascade branded markDirty now; queue store tracking
      // callbacks (no brand) for the deferred flush — do not drop them.
      const deferred = isSignalNotificationDeferred();
      [...subscribers].forEach((subscriber) => {
        if (deferred && !(subscriber as any).__m) {
          queuePendingSignalCallback(subscriber);
          return;
        }
        try {
          subscriber();
        } catch {
          // Ignore subscriber errors
        }
      });
    } finally {
      dirtyCascadeDepth--;
      if (dirtyCascadeDepth === 0) dirtyCascadeSeen.clear();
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
      ((currentOuterSubscriber as any)._fx ??= new Set()).add(subscribers);
      // Store trackers that only read via computed() get no proxy deps; mark
      // them so subscribe() does not promote them to globals (unrelated writes).
      (currentOuterSubscriber as any)._c = 1;
    }

    if (isDirty) {
      let recomputeLoopCounter = 0;
      const MAX_RECOMPUTE_LOOPS = 5;

      while (isDirty && recomputeLoopCounter < MAX_RECOMPUTE_LOOPS) {
        recomputeLoopCounter++;
        isDirty = false;

        const prevInnerSubscriber = getCurrentSubscriber();
        setCurrentSubscriber(markDirty);

        try {
          cachedValue = fn.call(context);
        } finally {
          setCurrentSubscriber(prevInnerSubscriber);
        }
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
