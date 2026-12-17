import { StoreState, ProxyContext } from "../types";
import { SubscriptionContext } from "../subscription";

// Extended context with shared state and functionality
export interface ExtendedProxyContext<T extends StoreState>
  extends ProxyContext<T> {
  subscriptionContext: SubscriptionContext<T>;
  proxiedCache: WeakMap<object, any>;
  makeReactive: (
    value: any,
    notifyParent?: () => void,
    currentPath?: string,
    /** Called when this nested object (or a descendant) is written. */
    onBump?: () => void
  ) => any;
}

// Helper function to get raw value from a potentially proxied value
export function getRawValue(value: any): any {
  return value && typeof value === "object" && value.__isProxy === true
    ? value.__raw
    : value;
}

// Helper to check if a value is a plain object (not array/date/class instance)
export function isPlainObject(value: unknown): value is Record<string, any> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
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
