// Define StoreState here as the single source of truth
export type StoreState = Record<string, any>;

type IsAny<P> = 0 extends 1 & P ? true : false;

type IsComputedProp<P> = IsAny<P> extends true
  ? false
  : [Exclude<P, undefined>] extends [ComputedValue<infer V, any>]
    ? V extends never
      ? false
      : true
    : false;

type IsOptionalKey<T, K extends keyof T> = Pick<T, K> extends Required<
  Pick<T, K>
>
  ? false
  : true;

type ComputedResult<P> = undefined extends P
  ? (Exclude<P, undefined> extends ComputedValue<infer V, any>
      ? V
      : never) | undefined
  : P extends ComputedValue<infer V, any>
    ? V
    : never;

/** The state as you read it: a computed value has the type of its result, and is readonly. */
export type StoreData<T> = {
  readonly [K in keyof T as IsComputedProp<T[K]> extends true
    ? IsOptionalKey<T, K> extends true
      ? never
      : K
    : never]: ComputedResult<T[K]>;
} & {
  [K in keyof T as IsComputedProp<T[K]> extends true
    ? IsOptionalKey<T, K> extends true
      ? K
      : never
    : never]: T[K];
} & {
  -readonly [K in keyof T as IsComputedProp<T[K]> extends true
    ? never
    : K]: T[K];
};

/** What each store has besides your keys. */
export interface Store<T extends StoreState> {
  /** The state as a plain object. `render()` follows it only with `stores`. With computed values: `json(store)`. */
  getState(): T;

  /** Writes several keys, but not computed ones. Returns null when nothing changed. */
  setState(partial: Partial<T>): {
    changedKeys: Set<string>;
    prevState: T;
    currentState: T;
  } | null;

  /**
   * The same as `onUpdate(store, subscriber)`. Returns a function that stops it.
   * With `skipInitialCall: true` it does not run at the start.
   */
  subscribe(
    subscriber: Subscriber<T>,
    options?: { skipInitialCall?: boolean }
  ): Unsubscribe;
}

import type { Subscriber, Unsubscribe } from "../../types";
import type { ComputedValue } from "../computed-value";
