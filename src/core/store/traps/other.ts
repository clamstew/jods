import { StoreState } from "../types";
import { isComputed } from "../../computed-value";
import { ExtendedProxyContext, shallowClone } from "./helpers";

// The has trap implementation
export function hasTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const { signals, ck } = context;
  const key = String(prop);

  return (
    signals.has(key) ||
    ck.has(key) ||
    Reflect.has(target, prop)
  );
}

// The ownKeys trap implementation
export function ownKeysTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T
): Array<string | symbol> {
  const { signals, ck } = context;
  // Batch API methods are non-enumerable on the target — Object.keys skips them.
  return [...new Set([...signals.keys(), ...Reflect.ownKeys(target), ...ck])];
}

// The getOwnPropertyDescriptor trap implementation
export function getOwnPropertyDescriptorTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): PropertyDescriptor | undefined {
  const { signals, ck, inst } = context;
  const key = String(prop);

  if (signals.has(key)) {
    const rawValue = signals.get(key)![0]();
    return {
      configurable: true,
      enumerable: true,
      writable: true,
      value: context.makeReactive(rawValue, () => {
        const sig = signals.get(key);
        if (sig) sig[1](shallowClone(sig[0]()));
      }, key),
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
