import { DiffResult } from "../types";

/**
 * Diff two snapshots without copying them. Parts they share are skipped, so
 * snapshots that reuse unchanged subtrees diff in time close to the change.
 * The result points into `a` and `b`: treat it as read-only.
 */
export function diffSnapshots(a: any, b: any): DiffResult | undefined {
  return eq(a, b) ? undefined : walk(a, b);
}

export const isObj = (value: any): value is Record<string, any> =>
  value !== null && typeof value === "object";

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
  if (a === b || (a !== a && b !== b)) return true; // NaN is no change either
  if (!isObj(a) || !isObj(b)) return false;

  p ??= new WeakMap();
  s ??= new WeakSet();
  if (p.has(a)) return p.get(a) === b;
  if (s.has(b)) return false;

  p.set(a, b);
  s.add(b);

  let same = Array.isArray(a) === Array.isArray(b);
  if (same && Array.isArray(a)) {
    same = a.length === b.length;
    for (let i = 0; same && i < a.length; i++) same = eq(a[i], b[i], p, s);
  } else if (same) {
    const keys = Object.keys(a);
    same =
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.hasOwn(b, key) && eq(a[key], b[key], p, s));
  }

  p.delete(a);
  s.delete(b);
  return same;
}

/**
 * Builds a diff while tracking ancestor pairs so cycles terminate and
 * diamond / DAG shares are still compared. Only for values that eq() finds different.
 */
function walk(
  a: any,
  b: any,
  p?: WeakMap<object, any>, // p: ancestor pairs (a -> b)
  s?: WeakSet<object> // s: ancestor objects from b
): DiffResult {
  // A list and an object have no keys in common: that is a new value. (#449)
  if (!isObj(a) || !isObj(b) || Array.isArray(a) !== Array.isArray(b))
    return { __old: a, __new: b };

  p ??= new WeakMap();
  s ??= new WeakSet();
  // Cycle or mismatched re-entry: stop rather than recurse forever.
  if (p.has(a) || s.has(b)) return { __circular: true };
  p.set(a, b);
  s.add(b);

  const diff: DiffResult = {};
  const at = (key: any, inA: boolean, inB: boolean) => {
    if (!inA) diff[key] = { __added: b[key] };
    else if (!inB) diff[key] = { __removed: a[key] };
    else if (!eq(a[key], b[key])) {
      const inner = walk(a[key], b[key], p, s);
      if (Object.keys(inner).length) diff[key] = inner;
    }
  };
  if (Array.isArray(a))
    for (let i = 0; i < a.length || i < b.length; i++) at(i, i < a.length, i < b.length);
  else
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)]))
      at(key, Object.hasOwn(a, key), Object.hasOwn(b, key));

  p.delete(a);
  s.delete(b);
  return diff;
}
