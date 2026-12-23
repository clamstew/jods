import { debug } from "../utils/debug";
import type { Store } from "../core/store"; // Adjusted path
import type { PersistOptions, VersionedState } from "./types"; // Import from local types.ts

/**
 * Symbol to mark properties that should never be persisted
 */
export const NEVER_PERSIST = Symbol("jods.neverPersist");

/**
 * Symbol to mark properties that should always be persisted
 */
export const ALWAYS_PERSIST = Symbol("jods.alwaysPersist");

/** Object keys are strings. The index of an array item is a number. */
type Path = (string | number)[];

const WILD = /^(\*|\d+)$/;

/**
 * How a dotted rule relates to a path: 1 when it names the path or something
 * above it, -1 when it names something below it, 0 when neither. A rule may
 * leave array indexes out, and any index means every item, so `users.token`,
 * `users.*.token` and `users.0.token` all mean the token of every user. `*`
 * also stands for any object key.
 */
function relate(rule: string[], path: Path, r = 0, p = 0): number {
  if (r === rule.length) return 1;
  if (p === path.length) return -1;
  const name = rule[r];
  if (typeof path[p] === "number")
    return relate(rule, path, WILD.test(name) ? r + 1 : r, p + 1);
  return name === path[p] || name === "*"
    ? relate(rule, path, r + 1, p + 1)
    : 0;
}

const relation = (rule: string, path: Path, fullPath: string): number =>
  rule === fullPath || fullPath.startsWith(rule + ".")
    ? 1
    : rule.includes(".")
      ? relate(rule.replace(/(\.\*)+$/, "").split("."), path)
      : 0;

/** True when a rule names this key at any depth, this path, or a parent. */
const covers = (
  rules: string[] | undefined,
  key: string,
  path: Path,
  fullPath: string
): boolean =>
  Array.isArray(rules) &&
  rules.some((rule) => rule === key || relation(rule, path, fullPath) > 0);

/**
 * True when the path is listed, is above a listed path, or is inside a listed
 * one. Listing something deeper narrows it: `["user", "user.name"]` keeps
 * only the name.
 */
const allows = (
  rules: string[],
  path: Path,
  fullPath: string,
  value: any
): boolean =>
  rules.some((rule) => {
    const found = relation(rule, path, fullPath);
    return (
      // A plain value has nothing below it to keep
      (found < 0 && (value == null || typeof value === "object")) ||
      (found > 0 &&
        (rule === fullPath || !rules.some((r) => r.startsWith(rule + "."))))
    );
  });

/**
 * Checks if a property should be persisted based on security options
 */
export function shouldPersistProperty<T>(
  key: string,
  value: any,
  path: Path = [],
  options: PersistOptions<T> = {},
  store?: Store<any>
): boolean {
  const keys = [...path, key];
  const names = path.filter((k): k is string => typeof k === "string");
  const fullPath = [...names, key].join(".");
  const listed = (rules: string[] | undefined) =>
    covers(rules, key, keys, fullPath);

  if (listed((store as any)?.[NEVER_PERSIST])) {
    debug.log(
      "persist",
      `Excluding property marked as never persist: ${fullPath}`
    );
    return false;
  }

  // ALWAYS_PERSIST wins over everything below
  if (listed((store as any)?.[ALWAYS_PERSIST])) {
    debug.log("persist", `Always persisting property: ${fullPath}`);
    return true;
  }

  if (listed(options.sensitiveKeys)) {
    debug.log("persist", `Excluding sensitive key: ${fullPath}`);
    return false;
  }

  if (
    options.allowList?.length &&
    !allows(options.allowList, keys, fullPath, value)
  ) {
    debug.log("persist", `Excluding key not in allowList: ${fullPath}`);
    return false;
  }

  if (listed(options.denyList)) {
    debug.log("persist", `Excluding denied key: ${fullPath}`);
    return false;
  }

  // Use custom filter if provided
  if (options.persistenceFilter) {
    const shouldPersist = options.persistenceFilter(key, value, names);
    if (!shouldPersist) {
      debug.log("persist", `Custom filter excluded key: ${fullPath}`);
    }
    return shouldPersist;
  }

  return true;
}

/**
 * Applies security filtering to the state object
 */
export function applySecurityFiltering<T>(
  state: VersionedState<T>,
  options: PersistOptions<T>,
  store?: Store<any>
): VersionedState<T> {
  // If no security options are provided and no store persistence boundaries, return the state as is
  if (
    !options.sensitiveKeys?.length &&
    !options.allowList?.length &&
    !options.denyList?.length &&
    !options.persistenceFilter &&
    (!store || (!(NEVER_PERSIST in store) && !(ALWAYS_PERSIST in store)))
  ) {
    return state;
  }

  // Create a filtered copy of the state
  const filteredState: Record<string, any> = {};

  // Always preserve version information
  if (state.version !== undefined) {
    filteredState.version = state.version;
  }

  // Check each top-level property
  for (const key in state) {
    if (key === "version") continue; // Already handled

    if (shouldPersistProperty(key, state[key], [], options, store)) {
      filteredState[key] = filterValue(state[key], [key], options, store);
    }
  }

  return filteredState as VersionedState<T>;
}

/**
 * Filters objects at any depth. Array items are filtered too, and keep their
 * place in the array.
 */
export function filterValue<T>(
  value: any,
  path: Path,
  options: PersistOptions<T>,
  store?: Store<any>
): any {
  if (Array.isArray(value))
    return value.map((item, i) =>
      filterValue(item, [...path, i], options, store)
    );
  return value && typeof value === "object"
    ? filterNestedObject(value, path, options, store)
    : value;
}

/**
 * Recursively filters nested objects based on security options
 */
export function filterNestedObject<T>(
  obj: Record<string, any>,
  path: Path,
  options: PersistOptions<T>,
  store?: Store<any>
): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key in obj) {
    if (shouldPersistProperty(key, obj[key], path, options, store))
      result[key] = filterValue(obj[key], [...path, key], options, store);
  }
  return result;
}
