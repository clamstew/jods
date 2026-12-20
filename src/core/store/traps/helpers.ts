import { StoreState, ProxyContext } from "../types";
import type { SubscriptionContext } from "../subscription";

// Extended context with shared state and functionality
export interface ExtendedProxyContext<T extends StoreState>
  extends ProxyContext<T> {
  sc: SubscriptionContext<T>; // sc: subscriptionContext
  proxiedCache: WeakMap<object, any>;
  makeReactive: (
    value: any,
    notifyParent?: () => void,
    currentPath?: string
  ) => any;
}

// Helper function to get raw value from a potentially proxied value
export function getRawValue(value: any): any {
  return value?.__isProxy ? value.__raw : value; // __isProxy: nested proxy marker; __raw: raw nested value
}

export const isPlainObject = (value: unknown): value is Record<string, any> => {
  if (!value || typeof value !== "object") return false;
  const p = Object.getPrototypeOf(value); // p: prototype
  return p === Object.prototype || p === null;
};

export const arrayMutatorMethods =
  "push,pop,shift,unshift,splice,sort,reverse".split(",");
