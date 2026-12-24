/**
 * A hint in development for one object under two root keys of a store:
 * `list.selected = list.rows[0]`. A change marks only the key it was made
 * through, so json(), and with it jods/persist and sync, reuses its old copy of the
 * other one (#460). Rules: `src/index.dev.ts`.
 *
 * It looks when json() is called, and speaks only when that call really gives an
 * old value. An object in two places that never changes, or whose two keys were
 * both written, gets no hint.
 */
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./core/store/subscriber-bag";
import { isComputed } from "./core/computed-value";
import { STORE_CTX, STORE_NESTED, STORE_OWN } from "./core/store/store-meta";

/** What json() saw at one call. */
type Seen = {
  roots: Map<string, unknown>;
  /** Objects under two keys or more: where, and their own values. */
  shared: Map<object, { paths: Map<string, string>; values: unknown[] }>;
};

/** It looks at every object, about 2 ms for this many. A larger store gets no hint. */
const MOST = 5_000;

/** Hints for one store. One with a root key for each row could give hundreds. */
const HINTS = 3;

/** A part of this store without its proxy. Undefined for what json() reads anew each time. */
function rawOf(value: any, ctx: any): any {
  if (value === null || typeof value !== "object") return;
  if (value.__isProxy !== true) return value[STORE_CTX] ? undefined : value; // __isProxy: part of a store
  return value[STORE_OWN] === ctx && !value[STORE_CTX] ? value.__raw : undefined; // __raw: raw nested value
}

/** Own values. A getter is not run. */
const valuesOf = (obj: any): [string, unknown][] =>
  Object.keys(obj).map((key) => [key, Object.getOwnPropertyDescriptor(obj, key)!.value]);

/** One value for another: json() is the same for an object with the same content. */
const alike = (a: any, b: any): boolean =>
  Object.is(a, b) || (!!a && !!b && typeof a === "object" && JSON.stringify(a) === JSON.stringify(b));

/** Keys and values in one list, to compare with later ones. */
const flat = (obj: any, ctx: any): unknown[] =>
  valuesOf(obj).flatMap(([key, v]) => [key, rawOf(v, ctx) ?? v]);

function look(ctx: any): Seen | undefined {
  const roots = new Map<string, unknown>();
  const first = new Map<object, [root: string, path: string]>();
  const shared: Seen["shared"] = new Map();
  let left = MOST;
  let root = "";
  let done: Set<object>; // per root key

  const walk = (value: unknown, path: string): void => {
    const obj = rawOf(value, ctx);
    if (!obj || done.has(obj) || --left < 0) return;
    done.add(obj);
    const values = valuesOf(obj);
    const before = first.get(obj);
    if (!before) first.set(obj, [root, path]);
    else {
      let entry = shared.get(obj);
      if (!entry) shared.set(obj, (entry = { paths: new Map([before]), values: flat(obj, ctx) }));
      entry.paths.set(root, path);
    }
    for (const [key, v] of values) {
      if (left < 0) return;
      if (isComputed(v)) roots.delete(root); // json() reads this key anew each time
      walk(v, Array.isArray(obj) ? `${path}[${key}]` : `${path}.${key}`);
    }
  };

  for (const [key, signal] of ctx.signals) {
    if (left < 0) return;
    if (ctx.ck.has(key) || signal[0].__del) continue; // ck: definedComputedKeys; __del: deleted tombstone
    root = key;
    done = new Set();
    const value = signal[0]();
    roots.set(key, value);
    walk(value, key);
  }
  return left < 0 ? undefined : { roots, shared };
}

export function watchSharedRows(store: any): void {
  const ctx = store[STORE_CTX];
  const said = new Set<string>();
  let last: Seen | undefined;
  let nested = ctx[STORE_NESTED];

  /** json() is about to reuse every root key except `written` and replaced ones. */
  const check = (written: unknown) => {
    const now = look(ctx);
    if (now && last && typeof written === "string") {
      for (const [obj, { paths, values }] of last.shared) {
        const path = paths.get(written);
        if (!path) continue;
        const is = flat(obj, ctx);
        if (is.length === values.length && is.every((v, i) => alike(v, values[i]))) continue;
        for (const [other, old] of paths) {
          const pair = [written, other].sort().join("\n");
          if (other === written || said.size >= HINTS || said.has(pair)) continue;
          // Replaced since then, so json() reads it anew
          if (!now.roots.has(other) || now.roots.get(other) !== last.roots.get(other)) continue;
          said.add(pair);
          console.warn(
            `[jods] "${old}" and "${path}" hold the same object. It was changed through "${written}", so json(), jods/persist and sync still have the old value in "${other}". Keep its id in one of them instead.`
          );
        }
      }
    }
    last = now;
  };

  // The core notes the written root key here, and json() clears it when it starts
  // to read the store. With `true` it reads everything.
  Object.defineProperty(ctx, STORE_NESTED, {
    configurable: true,
    enumerable: true,
    get: () => nested,
    set(value) {
      const written = nested;
      nested = value;
      if (value !== undefined) return;
      const reader = getCurrentSubscriber();
      setCurrentSubscriber(null);
      try {
        check(written);
      } catch {
        last = undefined; // A value that cannot be looked at gets no hint
      } finally {
        setCurrentSubscriber(reader);
      }
    },
  });
}
