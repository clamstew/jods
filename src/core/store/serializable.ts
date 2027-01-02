import { isComputed } from "../computed-value";
import { debug } from "../../utils/debug";
import { bare, isPlain, storeOf, untracked } from "./engine";

/**
 * Development-only guards for non-JSON-serializable store values.
 *
 * Call sites must be wrapped in `process.env.NODE_ENV !== "production"` so
 * Vite's production `define` + minify dead-code-eliminate both the calls and
 * this module from published bundles. Warnings go through `debug.warn` so
 * `vite.strip-debug.js` also strips any leftover call sites.
 */

type Warnings = Map<string, { first: string; more: number }>;

/** Keep the first path for each reason and count the rest. */
function warnNonSerializable(warnings: Warnings, path: string, reason: string): void {
  const seen = warnings.get(reason);
  if (seen) seen.more++;
  else warnings.set(reason, { first: path, more: 0 });
}

function report(path: string, reason: string, more: number): void {
  const suffix = more ? ` (${more} more with the same problem)` : "";
  debug.warn(
    "store",
    `Non-serializable value at "${path}": ${reason}${suffix}. jods store state should be JSON-serializable (or a computed() value).`
  );
}

/** True when `value` is the store with the context `sc`, or holds it somewhere. */
function holds(value: any, sc: object, seen: Set<object>): boolean {
  if (value === null || typeof value !== "object") return false;
  const ctx = storeOf(value);
  const raw = bare(value);
  if (ctx === sc) return true;
  if (seen.has(raw)) return false;
  seen.add(raw);
  if (!isPlain(raw)) return false;
  // Descriptors, so that no getter runs.
  return Object.values(Object.getOwnPropertyDescriptors(raw)).some((d: any) =>
    holds(d.value, sc, seen)
  );
}

function walk(
  value: unknown,
  path: string,
  visited: WeakSet<object>,
  sc: object | undefined, // sc: context of the store that `value` goes into
  seen: Set<object>, // seen: what holds() has already looked at
  warnings: Warnings
): void {
  if (value === null) return;

  const valueType = typeof value;

  if (valueType === "string" || valueType === "boolean") return;

  if (valueType === "number") {
    if (!Number.isFinite(value as number)) {
      warnNonSerializable(warnings, path, `number is ${String(value)}`);
    }
    return;
  }

  if (valueType === "undefined") {
    warnNonSerializable(warnings, path, "undefined is not JSON-serializable");
    return;
  }

  if (valueType === "bigint") {
    warnNonSerializable(warnings, path, "BigInt is not JSON-serializable");
    return;
  }

  if (valueType === "symbol") {
    warnNonSerializable(warnings, path, "Symbol is not JSON-serializable");
    return;
  }

  if (valueType === "function") {
    if (isComputed(value)) return;
    warnNonSerializable(warnings, path, "functions are not JSON-serializable");
    return;
  }

  if (valueType !== "object") return;

  // A store in a store is fine, and it has checked its own state. Only a store
  // that ends up inside itself is a circle.
  if (storeOf(value)) {
    if (sc && holds(value, sc, seen!))
      warnNonSerializable(warnings, path, "circular reference (the store is inside itself)");
    return;
  }

  // Unwrap nested jods proxies so we inspect the raw value
  const raw = bare(value);
  if (raw !== value) {
    walk(raw, path, visited, sc, seen, warnings);
    return;
  }

  if (visited.has(value as object)) {
    warnNonSerializable(warnings, path, "circular reference");
    return;
  }
  visited.add(value as object);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk(value[i], `${path}[${i}]`, visited, sc, seen, warnings);
    }
    return;
  }

  if (value instanceof Map) {
    warnNonSerializable(warnings, path, "Map is not JSON-serializable");
    return;
  }

  if (value instanceof Set) {
    warnNonSerializable(warnings, path, "Set is not JSON-serializable");
    return;
  }

  if (value instanceof Date) {
    warnNonSerializable(
      warnings,
      path,
      "Date is not JSON-serializable (use an ISO string)"
    );
    return;
  }

  if (!isPlain(value)) {
    const ctor = (value as object).constructor;
    const name = ctor?.name ? ctor.name : "object";
    warnNonSerializable(
      warnings,
      path,
      `class instance (${name}) is not JSON-serializable`
    );
    return;
  }

  for (const key of Reflect.ownKeys(value as object)) {
    if (typeof key === "symbol") {
      warnNonSerializable(
      warnings,
        `${path}[${String(key)}]`,
        "Symbol keys are not JSON-serializable"
      );
      continue;
    }

    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    // Getter-defined computed properties are intentionally supported
    if (descriptor?.get) continue;

    walk(
      (value as Record<string, unknown>)[key],
      path === "state" ? key : `${path}.${key}`,
      visited,
      sc,
      seen,
      warnings
    );
  }
}

/**
 * Warn about non-serializable values in store state (dev/test only).
 * No-op body in production after Vite `define` + DCE.
 */
export function checkStoreStateSerializable(
  value: unknown,
  path = "state",
  sc?: object
): void {
  if (process.env.NODE_ENV === "production") return;
  const warnings: Warnings = new Map();
  try {
    untracked(() => walk(value, path, new WeakSet(), sc, new Set(), warnings));
  } finally {
    for (const [reason, warning] of warnings) {
      report(warning.first, reason, warning.more);
    }
  }
}
