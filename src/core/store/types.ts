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

/** @internal */
declare const StoreBrand: unique symbol;

/**
 * A store is its data and nothing else: no subscribe(), no getState(). `onUpdate(store, fn)` hears of changes, `json(store)` is a copy.
 * The type only says that something wants a store.
 */
export interface Store<T extends StoreState> {
  /** @internal Only a type: an object from inside of a store, or a number, is no store. */
  readonly [StoreBrand]: T;
}

import type { ComputedValue } from "../computed-value";
