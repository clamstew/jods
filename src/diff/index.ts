import { DiffResult } from "../types";
import { json } from "../json";
import { Store, StoreState } from "../core/store";
import { diffSnapshots } from "./walk";

/**
 * Compares two objects and returns their differences
 * @param a - The first object
 * @param b - The second object
 * @returns An object containing differences, or undefined if objects are equal
 */
export function diff<T extends StoreState, U extends StoreState>(
  a: T | (T & Store<T>),
  b: U | (U & Store<U>)
): DiffResult | undefined {
  return diffSnapshots(json(a), json(b));
}
