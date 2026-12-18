import { StoreState, ProxyContext } from "../types";
import type { SubscriptionContext } from "../subscription";

// Extended context with shared state and functionality
export interface ExtendedProxyContext<T extends StoreState>
  extends ProxyContext<T> {
  sc: SubscriptionContext<T>;
  proxiedCache: WeakMap<object, any>;
  makeReactive: (
    value: any,
    notifyParent?: () => void,
    currentPath?: string
  ) => any;
}

export function getRawValue(value: any): any {
  return value && typeof value === "object" && value.__isProxy === true
    ? value.__raw
    : value;
}

export function shallowClone(v: any) {
  return Array.isArray(v)
    ? [...v]
    : v !== null && typeof v === "object"
    ? { ...v }
    : v;
}

export function isPlainObject(value: unknown): value is Record<string, any> {
  if (typeof value !== "object" || value === null) return false;
  const p = Object.getPrototypeOf(value);
  return p === Object.prototype || p === null;
}

export const arrayMutatorMethods =
  "push,pop,shift,unshift,splice,sort,reverse".split(",");
