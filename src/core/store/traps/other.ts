import { StoreState } from "../types";
import { isComputed } from "../../computed-value";
import { ExtendedProxyContext } from "./helpers";

// The has trap implementation
export function hasTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const { signals, ck } = context;
  const key = String(prop);

  if (ck.has(key) || Reflect.has(target, prop)) return true;
  const signal = signals.get(key);
  // Tombstoned signals (deleted but kept for computed rebind) are absent.
  return !!signal && !(signal[0] as any).__del;
}

// The ownKeys trap implementation
export function ownKeysTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T
): Array<string | symbol> {
  const { signals, ck } = context;
  // Batch API methods are non-enumerable on the target — Object.keys skips them.
  // Skip tombstoned signals left behind by delete for computed rebind.
  const keys = new Set<string | symbol>(ck);
  for (const [k, signal] of signals)
    if (!(signal[0] as any).__del) keys.add(k);
  for (const k of Reflect.ownKeys(target)) keys.add(k);
  return [...keys];
}

// The getOwnPropertyDescriptor trap implementation
export function getOwnPropertyDescriptorTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): PropertyDescriptor | undefined {
  const { signals, ck } = context;
  const key = String(prop);

  // Prefer sc.proxy — GOPD may run before any get/set sets `inst`.
  const p = context.sc.proxy; // p: store proxy

  // Native accessors first (getter keys have no signal).
  const own = Reflect.getOwnPropertyDescriptor(target, prop); // own: own descriptor
  if (own?.get) {
    return {
      configurable: true,
      enumerable: !!own.enumerable,
      get: () => own.get!.call(p),
      set: own.set ? (v: any) => own.set!.call(p, v) : undefined,
    };
  }

  const signal = signals.get(key);
  if (signal && !(signal[0] as any).__del) {
    const rawValue = signal[0]();
    return {
      configurable: true,
      enumerable: true,
      writable: true,
      value: context.makeReactive(rawValue, () => {
        (signal[0] as any).N = 1; // N: force write after revive
        signal[1](signal[0]());
      }),
    };
  }

  if (ck.has(key)) {
    const computedFn = Reflect.get(target, prop);
    if (isComputed(computedFn)) {
      return {
        configurable: true,
        enumerable: true,
        get: () => (computedFn as any).call(p),
        set:
          typeof (computedFn as any).set === "function"
            ? (v) => (computedFn as any).set.call(p, v)
            : undefined,
      };
    }
  }

  return own;
}
