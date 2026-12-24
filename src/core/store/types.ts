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

/**
 * Unwrap `computed()` values so store reads use the computed return type.
 * Homomorphic mapped type: required keys stay required.
 * Required computed keys are readonly. Optional computed keys stay writable
 * so later `computed()` assignment still type-checks. Plain data keys stay mutable.
 */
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

/**
 * Store interface for interacting with jods store
 */
export interface Store<T extends StoreState> {
  /**
   * Get a JSON-serializable snapshot of the current state
   */
  getState(): T;

  /**
   * Apply a partial update (own keys only; skips read-only computed keys).
   * No-ops when nothing changed.
   */
  setState(partial: Partial<T>): {
    changedKeys: Set<string>;
    prevState: T;
    currentState: T;
  } | null;

  /**
   * Subscribe to store changes with automatic dependency tracking
   * @param subscriber Callback function that receives current and previous state
   * @param options Subscription options (skipInitialCall)
   * @returns Unsubscribe function
   */
  subscribe(
    subscriber: Subscriber<T>,
    options?: { skipInitialCall?: boolean }
  ): Unsubscribe;
}

import type { Subscriber, Unsubscribe } from "../../types";
import type { ComputedValue } from "../computed-value";
