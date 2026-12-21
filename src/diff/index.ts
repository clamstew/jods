import { DiffResult } from "../types";
import { json } from "../json";
import { Store, StoreState } from "../core/store";
import type { StoreData } from "../core/store/types";

/**
 * Compares two objects and returns their differences
 * @param a - The first object
 * @param b - The second object
 * @returns An object containing differences, or undefined if objects are equal
 */
export function diff<T extends StoreState, U extends StoreState>(
  a: T | (T & Store<T>) | (StoreData<T> & Store<T>),
  b: U | (U & Store<U>) | (StoreData<U> & Store<U>)
): DiffResult | undefined {
  const objA = json(a);
  const objB = json(b);

  if (eq(objA, objB)) return undefined;
  return walk(objA, objB);
}

/**
 * Deep equality with ancestor-pair cycle detection.
 * Shared (non-cyclic) references are compared on each visit.
 */
function eq(
  a: any,
  b: any,
  p?: WeakMap<object, any>, // p: ancestor pairs (a -> b)
  s?: WeakSet<object> // s: ancestor objects from b
): boolean {
  if (a === b) return true;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  ) {
    return false;
  }

  p ??= new WeakMap();
  s ??= new WeakSet();
  if (p.has(a)) return p.get(a) === b;
  if (s.has(b)) return false;

  p.set(a, b);
  s.add(b);

  let same = true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      same = false;
    } else {
      for (let i = 0; same && i < a.length; i++) same = eq(a[i], b[i], p, s);
    }
  } else {
    const keysA = Object.keys(a);
    if (keysA.length !== Object.keys(b).length) same = false;
    else {
      for (const key of keysA) {
        if (
          !Object.prototype.hasOwnProperty.call(b, key) ||
          !eq(a[key], b[key], p, s)
        ) {
          same = false;
          break;
        }
      }
    }
  }

  p.delete(a);
  s.delete(b);
  return same;
}

/**
 * Builds a diff while tracking ancestor pairs so cycles terminate and
 * diamond / DAG shares are still compared.
 */
function walk(
  a: any,
  b: any,
  p?: WeakMap<object, any>, // p: ancestor pairs (a -> b)
  s?: WeakSet<object> // s: ancestor objects from b
): DiffResult {
  if (a === b) return {};
  if (b === undefined) return { __old: a, __new: undefined };
  if (a === undefined) return { __old: undefined, __new: b };
  if (typeof a !== typeof b) return { __old: a, __new: b };

  if (
    typeof a === "object" &&
    a !== null &&
    typeof b === "object" &&
    b !== null
  ) {
    p ??= new WeakMap();
    s ??= new WeakSet();
    // Cycle or mismatched re-entry: stop rather than recurse forever.
    if (p.has(a) || s.has(b)) return { __circular: true };

    p.set(a, b);
    s.add(b);
    const result =
      Array.isArray(a) && Array.isArray(b) ? arr(a, b, p, s) : obj(a, b, p, s);
    p.delete(a);
    s.delete(b);
    return result;
  }

  return { __old: a, __new: b };
}

function arr(
  a: any[],
  b: any[],
  p: WeakMap<object, any>, // p: ancestor pairs (a -> b)
  s: WeakSet<object> // s: ancestor objects from b
): DiffResult {
  const diff: DiffResult = {};
  const maxLength = Math.max(a.length, b.length);
  let hasDiff = false;

  for (let i = 0; i < maxLength; i++) {
    if (i >= a.length) {
      diff[i] = { __added: b[i] };
      hasDiff = true;
    } else if (i >= b.length) {
      diff[i] = { __removed: a[i] };
      hasDiff = true;
    } else if (!eq(a[i], b[i])) {
      const elementDiff = walk(a[i], b[i], p, s);
      if (Object.keys(elementDiff).length > 0) {
        diff[i] = elementDiff;
        hasDiff = true;
      }
    }
  }
  return hasDiff ? diff : {};
}

function obj(
  a: Record<string, any>,
  b: Record<string, any>,
  p: WeakMap<object, any>, // p: ancestor pairs (a -> b)
  s: WeakSet<object> // s: ancestor objects from b
): DiffResult {
  const diff: DiffResult = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

  for (const key of keys) {
    if (!(key in a)) {
      diff[key] = { __added: b[key] };
    } else if (!(key in b)) {
      diff[key] = { __removed: a[key] };
    } else if (!eq(a[key], b[key])) {
      const propertyDiff = walk(a[key], b[key], p, s);
      if (Object.keys(propertyDiff).length > 0) {
        diff[key] = propertyDiff;
      }
    }
  }
  return diff;
}
