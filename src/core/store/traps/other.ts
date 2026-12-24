import { StoreState } from "../types";
import type { SubscriptionContext } from "../subscription";
import { trackKey, trackKeys } from "./helpers";

// The has trap implementation
export function hasTrap<T extends StoreState>(
  sc: SubscriptionContext<T>, // sc: subscriptionContext
  target: T,
  prop: string | symbol
): boolean {
  if (typeof prop === "string") trackKey(sc, prop);
  return Reflect.has(target, prop);
}

// The ownKeys trap implementation
export function ownKeysTrap<T extends StoreState>(
  sc: SubscriptionContext<T>, // sc: subscriptionContext
  target: T
): Array<string | symbol> {
  const { signals, ck } = sc;
  trackKeys(sc);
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
  sc: SubscriptionContext<T>, // sc: subscriptionContext
  target: T,
  prop: string | symbol
): PropertyDescriptor | undefined {
  const { signals } = sc;
  const key = String(prop);

  trackKeys(sc);
  const signal = signals.get(key);
  if (signal && !(signal[0] as any).__del) { // __del: deleted tombstone
    const rawValue = signal[0]();
    return {
      configurable: true,
      enumerable: true,
      writable: true,
      value: sc.makeReactive!(rawValue, () => signal[1](signal[0](), 1), key),
    };
  }

  return Reflect.getOwnPropertyDescriptor(target, prop);
}
