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

/**
 * Options for store context/framework detection
 */
export interface StoreContextOptions {
  context?: "react" | "remix" | "preact" | null;
}

// No need for a separate export type { StoreState } if defined with export type directly.

// Added ProxyContext
import { Signal, Subscriber, Unsubscribe } from "../../types"; // For types used in ProxyContext
import type { ComputedValue } from "../computed-value";

export interface ProxyContext<T extends StoreState> {
  signals: Map<string, Signal<any>>;
  ck: Set<string>; // ck: definedComputedKeys
  sd: Map<Subscriber<T>, Set<string>>; // sd: subscriberDeps; From SubscriptionContext, needed for dep tracking in get
  pb: { value: T }; // pb: previousStateContainer
  inst: T & Store<T>; // inst: storeInstance; The proxy instance itself, for internal calls like getState
  // Reference to the fuller subscription context for calling subscribe/unsubscribe on the main store instance
  // This creates a circular dependency if SubscriptionContext also holds ProxyContext.
  // Better: The main createStore function will have access to both contexts.
  // The proxy handler will be created with references to specific functions or smaller contexts if needed.
  // For now, let sc be passed separately to createProxyHandler. // sc: subscriptionContext
}
