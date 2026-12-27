import { DiffResult } from "../types";
import { json } from "../json";
import { Store, StoreState } from "../core/store";
import { diffSnapshots } from "./walk";

export type { DiffResult } from "../types";

/** What changed from `a` to `b`, for example `{ n: { __old: 1, __new: 2 } }`, or undefined. */
export function diff<T extends StoreState, U extends StoreState>(
  a: T | (T & Store<T>),
  b: U | (U & Store<U>)
): DiffResult | undefined {
  return diffSnapshots(json(a), json(b));
}
