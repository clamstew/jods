import { ComputeFunction } from "../types";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
  isSignalNotificationDeferred,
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
    subs.forEach((subscriber) => {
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
    isDirty = true;

    // During store.batch, signal writes are deferred. Only flip dirty here —
    // store subscribers are flushed once when the batch ends.
    if (isSignalNotificationDeferred()) {
      return;
    }

    if (subscribers.size > 0) {
      subscribers.forEach((subscriber) => {
        // Store trackers (`._j`) are painted once via notifySubscribersForProxySet.
        // Calling them here as well double-fires when the subscriber also read the
        // underlying dep. Flag for a single flush in the store notify wave.
        if ((subscriber as any)._j) {
          (subscriber as any).__pc = 1;
          return;
        }
        try {
          subscriber();
        } catch {
          // Ignore subscriber errors
        }
      });
    }
  };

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
