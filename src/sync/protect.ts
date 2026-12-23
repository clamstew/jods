import type { StoreState } from "../core/store";
import { isObj, MARKERS, markerOf } from "./computed";
import { isUnsafeKey, type Changes } from "./patch";
import type { SyncOptions } from "./types";

type Path = string[];

/** Rules that still apply below one point in the state tree. */
interface Rules {
  allow: Path[] | null; // null: everything below is allowed
  deny: Path[];
  names: Set<string>; // blocked at any depth
  item?: boolean; // a list item
}

const isFree = (r: Rules) => !r.allow && !r.deny.length && !r.names.size;

const toPath = (path: PropertyKey): Path => {
  const parts = String(path).split(".");
  // "a.*" covers the same values as "a"
  while (parts.length > 1 && parts[parts.length - 1] === "*") parts.pop();
  return parts;
};

// List items move, so a number in a blocked path says nothing about which item
// is meant: it blocks all of them. Lists can also turn into objects and back
// between two messages, so this holds for any key that is a number.
const anyNumber = (key: string) => key.replace(/^\d+$/, "0");

const step = (paths: Path[], key: string): Path[] =>
  paths.filter(([p]) => p === "*" || p === key).map((p) => p.slice(1));

/** Rules for `parent[key]`, or null when that key must not sync. */
function child(r: Rules, key: string, inList: boolean): Rules | null {
  // Setting the length of a list removes items, so it needs access to all of them
  if (inList && key === "length" && !child(r, "0", inList)) return null;
  const id = anyNumber(key);
  // As a data key, a marker name would be read as a marker
  if (isUnsafeKey(key) || MARKERS.includes(key) || r.names.has(id)) return null;
  const deny = step(r.deny, id);
  if (deny.some((p) => !p.length)) return null;
  // A position allows nothing, for the same reason. The store itself is never
  // a list, so there a number is a name
  let allow =
    r.allow && step(r.allow, inList || (id === "0" && r.item != null) ? "*" : key);
  if (allow) {
    if (!allow.length) return null;
    if (allow.some((p) => !p.length)) allow = null;
  }
  return { allow, deny, names: r.names, item: inList };
}

/** Copy of a plain value without the parts that must not sync. */
function strip(value: any, r: Rules): any {
  // Only something below this point is allowed, and a primitive has no "below"
  if (!isObj(value)) return r.allow ? undefined : value;
  const list = Array.isArray(value);
  const out: any = list ? [] : {};
  for (const key of Object.keys(value)) {
    const next = child(r, key, list);
    const kept = next && strip(value[key], next);
    if (next && kept !== undefined) out[key] = kept;
  }
  return out;
}

/** True when `local` holds a value that the remote must not touch. */
function guards(local: any, r: Rules): boolean {
  // A user that is null until login is not a value to protect
  if (isFree(r) || local == null) return false;
  if (!isObj(local)) return !!r.allow;
  const list = Array.isArray(local);
  return Object.keys(local).some((key) => {
    const next = child(r, key, list);
    return !next || guards(local[key], next);
  });
}

/** Incoming "set to `value`" that keeps guarded local values in place. */
function replace(value: any, r: Rules, local: any): any {
  if (!guards(local, r)) {
    const kept = strip(value, r);
    return kept === undefined ? kept : { __new: kept };
  }
  const list = Array.isArray(local);
  value ??= list ? [] : {};
  // Not mergeable, so the guarded value wins
  if (!isObj(value) || !isObj(local) || Array.isArray(value) !== list) return;
  const out: Record<string, any> = {};
  for (const key of new Set([...Object.keys(value), ...Object.keys(local)])) {
    const next = child(r, key, list);
    const change =
      next &&
      (Object.hasOwn(value, key)
        ? replace(value[key], next, local[key])
        : remove(next, local[key]));
    if (change) out[key] = change;
  }
  return out;
}

/** Incoming delete. A whole list item may go; elsewhere guarded values stay. */
function remove(r: Rules, local: any): any {
  return r.item || !guards(local, r)
    ? { __removed: true }
    : replace(null, r, local);
}

function filterChange(change: any, r: Rules, local: any, incoming: boolean): any {
  if (isFree(r)) return change;
  const marked = markerOf(change);
  if (isObj(change) && !Array.isArray(change) && !marked)
    return incoming && !isObj(local) && guards(local, r)
      ? undefined
      : filterKeys(change, r, local, incoming);
  if (incoming) {
    if (marked === "__circular") return;
    return change === null || marked === "__removed" || marked === "__old"
      ? remove(r, local)
      : replace(marked ? change[marked] : change, r, local);
  }
  if (!marked) return strip(change, r);
  const out: Record<string, any> = {};
  for (const key of Object.keys(change)) {
    const kept = MARKERS.includes(key) ? strip(change[key], r) : undefined;
    if (kept !== undefined) out[key] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}

function filterKeys(changes: any, r: Rules, local: any, incoming: boolean): any {
  const out: Record<string, any> = {};
  for (const key of Object.keys(changes)) {
    const next = child(r, key, Array.isArray(local));
    const change = next && filterChange(changes[key], next, local?.[key], incoming);
    if (next && change !== undefined) out[key] = change;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Build the filter for `allowKeys`, `allowPaths` and `sensitiveKeys`.
 * Returns undefined when none are set. `local` is the current snapshot.
 * Blocked values in it are kept when `incoming` is set.
 */
export function createPathFilter<T extends StoreState>(
  options: SyncOptions<T>
): ((
      changes: Changes<T>,
      local: T,
      incoming: boolean
    ) => Changes<T> | undefined) | undefined {
  const paths = (options.allowPaths ?? []).map(toPath);
  // A path below an allowed key narrows that key.
  const keys = (options.allowKeys ?? [])
    .map(toPath)
    .filter((k) => k.length > 1 || !paths.some((p) => p[0] === k[0]));
  const allow = [...paths, ...keys];
  const sensitive = (options.sensitiveKeys ?? []).map(String);
  const isPath = (key: string) => /[.*]/.test(key);
  const rules: Rules = {
    allow: allow.length ? allow : null,
    deny: sensitive.filter(isPath).map((key) => toPath(key).map(anyNumber)),
    names: new Set(sensitive.filter((key) => !isPath(key)).map(anyNumber)),
  };
  if (isFree(rules)) return;
  return (changes, local, incoming) =>
    filterKeys(changes, rules, local, incoming);
}
