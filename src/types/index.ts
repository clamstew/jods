/** Reads what it needs from the store. It gets no arguments. */
export type Subscriber = () => void;

/** Stops a subscriber. When `Symbol.dispose` exists, `using stop = store.subscribe(...)` unsubscribes. */
export type Unsubscribe = typeof Symbol extends {
  readonly dispose: infer S extends symbol;
}
  ? (() => void) & { [K in S]: () => void }
  : () => void;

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
