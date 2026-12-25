/** Gets the state after and before the change. */
export type Subscriber<T = any> = (state: T, prevState?: T) => void;

/** Stops a subscriber. */
export type Unsubscribe = () => void;

/** What `computed()` takes. */
export type ComputeFunction<T = any> = () => T;

// Single ComputedValue definition lives in core/computed-value (runtime + types).
import type { ComputedValue } from "../core/computed-value";
export type { ComputedValue } from "../core/computed-value";

/** The type of the result of a computed value. */
export type UnwrapComputedValue<T> = T extends ComputedValue<infer U, any>
  ? U
  : T;

/** The same for each key. */
export type UnwrapComputedStore<T> = {
  [K in keyof T]: UnwrapComputedValue<T[K]>;
};

/**
 * Signal read function type
 * @public
 */
export type SignalReader<T> = () => T;

/**
 * Signal write function type
 * @public
 */
export type SignalWriter<T> = (value: T, force?: unknown) => void;

/**
 * Signal tuple type [read, write]
 * @public
 */
export type Signal<T> = [SignalReader<T>, SignalWriter<T>];

/** What `diff()` returns. */
export interface DiffResult {
  [key: string]: any;
}

/**
 * Type for stores that have computed properties
 * @public
 */
export type StoreWithComputed<T, C extends Record<string, any>> = T & {
  [K in keyof C]: ComputedValue<C[K]>;
};
