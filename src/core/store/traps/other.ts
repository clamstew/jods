import { StoreState } from "../types";
import { isComputed } from "../../computed-value";
import { getCurrentSubscriber } from "../subscriber-bag";
import { ExtendedProxyContext, readKeys, trackKey, trackKeys } from "./helpers";

// The has trap implementation
export function hasTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const { signals, ck } = context;
  const key = String(prop);

  if (typeof prop === "string") {
    trackKey(context.sc, key);
    if (!getCurrentSubscriber()) readKeys(target);
  }
  if (ck.has(key) || Reflect.has(target, prop)) return true;
  const signal = signals.get(key);
  // Tombstoned signals (deleted but kept for computed rebind) are absent.
  return !!signal && !(signal[0] as any).__del; // __del: deleted tombstone
}

// The ownKeys trap implementation
export function ownKeysTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T
): Array<string | symbol> {
  const { signals, ck } = context;
  trackKeys(context.sc, target);
  // Batch API methods are non-enumerable on the target — Object.keys skips them.
  // Skip tombstoned signals left behind by delete for computed rebind.
  const keys = new Set<string | symbol>(ck);
  for (const [k, signal] of signals)
    if (!(signal[0] as any).__del) keys.add(k); // __del: deleted tombstone
  for (const k of Reflect.ownKeys(target)) keys.add(k);
  return [...keys];
}

// The getOwnPropertyDescriptor trap implementation
export function getOwnPropertyDescriptorTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): PropertyDescriptor | undefined {
  const { signals, ck, inst } = context;
  const key = String(prop);

  trackKeys(context.sc, target);
  const signal = signals.get(key);
  if (signal && !(signal[0] as any).__del) { // __del: deleted tombstone
    const rawValue = signal[0]();
    return {
      configurable: true,
      enumerable: true,
      writable: true,
      value: context.makeReactive(rawValue, () => signal[1](signal[0](), 1), key),
    };
  }

  if (ck.has(key)) {
    const computedFn = Reflect.get(target, prop);
    if (isComputed(computedFn)) {
      return {
        configurable: true,
        enumerable: true,
        get: () => (computedFn as any).call(inst),
        set:
          typeof (computedFn as any).set === "function"
            ? (v) => (computedFn as any).set.call(inst, v)
            : undefined,
      };
    }
  }

  return Reflect.getOwnPropertyDescriptor(target, prop);
}
