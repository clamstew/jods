/**
 * `jods/persist/local` also takes over what other tabs save. With `jods/sync` on
 * the same store, a change reaches another tab in two ways, and an old value can
 * overtake a new one (#430). Both modules note here what they follow.
 */
import { STORE_CTX } from "../core/store/store-meta";
import { hint } from "./hint";

type Use = { covers: (key: string) => boolean; key?: string }; // key: storage key, only for persist
type Uses = { local: Set<Use>; sync: Set<Use> };

// By name, so the ESM and the CJS build share it
const all: WeakMap<object, Uses> = ((globalThis as any)[Symbol.for("jods.dev")] ??= new WeakMap());

/** Root keys with data, without making the running reader follow them. */
function dataKeys(store: any): string[] {
  const ctx = store[STORE_CTX];
  if (!ctx) return Object.keys(store);
  return [...ctx.signals.keys()].filter((key) => !ctx.ck.has(key) && !ctx.signals.get(key)[0].__del); // __del: deleted
}

/** Returns a function for when it stops. */
export function uses(store: any, kind: keyof Uses, use: Use): () => void {
  let both = all.get(store);
  if (!both) all.set(store, (both = { local: new Set(), sync: new Set() }));
  both[kind].add(use);
  for (const other of both[kind === "sync" ? "local" : "sync"])
    if (dataKeys(store).some((key) => use.covers(key) && other.covers(key)))
      hint(
        "jods/persist/local and sync() follow the same store. When the app is open in two tabs, the last change can be lost. " +
          'Use the full jods/persist together with sync(): import { persist } from "jods/persist"; ' +
          `persist(localStorage, store, { key: ${JSON.stringify(use.key ?? other.key)} }).`
      );
  const set = both[kind];
  return () => void set.delete(use);
}
