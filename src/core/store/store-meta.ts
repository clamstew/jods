/**
 * Hidden brands / slots on the store subscription context.
 * Symbols keep long property names out of the `{ store }` gzip budget and let
 * tree-shakeable json() read generation + nested dirty keys without a WeakMap.
 */
export const STORE_CTX = /*#__PURE__*/ Symbol();
/** Notify-wave generation (dedupe + json cache epoch). */
export const STORE_GEN = /*#__PURE__*/ Symbol();
/** Shared (current, previous) snapshot for one notify wave. */
export const STORE_SNAP = /*#__PURE__*/ Symbol();
/** Root key of last nested in-place write since json(), or true for full. */
export const STORE_NESTED = /*#__PURE__*/ Symbol();
/** suppressNotifications */
export const STORE_QUIET = /*#__PURE__*/ Symbol();
/** originalSuppressNotifications (nested batch restore) */
export const STORE_QUIET0 = /*#__PURE__*/ Symbol();

/** Bump notify generation (json cache epoch + subscriber self-dedupe). */
export function bumpStoreGen(ctx: {
  [STORE_GEN]?: number;
}): void {
  ctx[STORE_GEN] = (ctx[STORE_GEN] ?? 0) + 1;
}

/**
 * Store whose set/delete trap is currently delivering notifications.
 * Used so __gen self-dedupe only applies to the home store's own write
 * (signal.write + notifySubscribers pair), not cross-store mid-wave deliveries.
 */
let writingSc: object | null = null;

export function enterStoreWrite(sc: object): object | null {
  const prev = writingSc;
  writingSc = sc;
  return prev;
}

export function exitStoreWrite(prev: object | null): void {
  writingSc = prev;
}

/** Run `fn` while `sc` is the active writer, then restore the previous writer. */
export function withStoreWrite<R>(
  sc: object | null | undefined,
  fn: () => R
): R {
  const prev = sc ? enterStoreWrite(sc) : null;
  try {
    return fn();
  } finally {
    if (sc) exitStoreWrite(prev);
  }
}

/** True when another store's set/delete trap is the active writer. */
export function isForeignStoreWrite(sc: object): boolean {
  return writingSc !== null && writingSc !== sc;
}

/** markDirty / trackers from a deleted top-level signal, awaiting re-add. */
const lostSubs = new WeakMap<object, Map<string, Set<() => void>>>();

/** Stash signal subscribers when a top-level key is deleted so re-add rebinds. */
export function stashLostSubs(
  sc: object,
  key: string,
  read: { subscribers?: Set<() => void> }
): void {
  const subs = read.subscribers;
  if (!subs?.size) return;
  let byKey = lostSubs.get(sc);
  if (!byKey) lostSubs.set(sc, (byKey = new Map()));
  let bag = byKey.get(key);
  if (!bag) byKey.set(key, (bag = new Set()));
  for (const cb of subs) bag.add(cb);
}

/** Rebind stashed listeners onto a re-created signal; run branded markDirty. */
export function rebindLostSubs(
  sc: object,
  key: string,
  read: { subscribers?: Set<() => void> }
): void {
  const byKey = lostSubs.get(sc);
  const bag = byKey?.get(key);
  if (!bag) return;
  byKey?.delete(key);
  const subs = read.subscribers;
  if (!subs) return;
  for (const cb of bag) {
    subs.add(cb);
    if ((cb as any).__m) cb();
  }
}
