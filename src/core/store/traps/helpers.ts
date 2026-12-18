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

// Helper function to get raw value from a potentially proxied value
export function getRawValue(value: any): any {
  return value?.__isProxy === true ? value.__raw : value;
}

/** Shallow clone so nested/in-place writes bump parent signal identity. */
export function shallowClone(v: any) {
  return Array.isArray(v)
    ? [...v]
    : v !== null && typeof v === "object"
    ? { ...v }
    : v;
}

// Helper to check if a value is a plain object (not array/date/class instance)
export function isPlainObject(value: unknown): value is Record<string, any> {
  const proto =
    value && typeof value === "object" ? Object.getPrototypeOf(value) : 0;
  return proto === Object.prototype || proto === null;
}

// Array methods that modify the array
export const arrayMutatorMethods = [
  "push",
  "pop",
  "shift",
  "unshift",
  "splice",
  "sort",
  "reverse",
];
