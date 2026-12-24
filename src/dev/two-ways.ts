/**
 * `jods/persist/local` takes over what other tabs save. With `jods/sync` on the
 * same store, a change can reach a tab in two ways, and an old value can come
 * after a new one (#430).
 *
 * Both modules only note here what really arrived and changed the store. The
 * hint comes when the same key has arrived in both ways.
 */
import { STORE_CTX, STORE_GEN } from "../core/store/store-meta";
import { hint, untracked } from "./hint";

type Seen = { tab: Set<string>; server: Set<string>; key: string };

// By name, so the ESM and the CJS build share it
const all: WeakMap<object, Seen> = ((globalThis as any)[Symbol.for("jods.2w")] ??= new WeakMap()); // 2w: two ways

type Method = "addEventListener" | "removeEventListener";
/** For a socket not its own method, which an app may have replaced. Never throws. */
function call(method: Method, target: any, type: string, fn: any): void {
  try {
    if (target === globalThis) target[method](type, fn);
    else EventTarget.prototype[method].call(target, type, fn);
  } catch {
    // Then there is no hint
  }
}

/**
 * Run `start`, which adds a listener for `type`, between two of ours. If the
 * store has changed from the first to the second, that listener changed it.
 * `keysOf` says which keys the event had. Returns what stops both.
 */
export function watchArrivals(
  target: any,
  type: string,
  store: any,
  from: "tab" | "server",
  keysOf: (e: any) => string[],
  start: () => () => void,
  key?: string
): () => void {
  let gen: unknown;
  const now = () => store[STORE_CTX]?.[STORE_GEN];
  const before = () => untracked(() => (gen = now()));
  const after = (e: unknown) =>
    untracked(() => {
      if (gen === now()) return;
      let seen = all.get(store);
      if (!seen) all.set(store, (seen = { tab: new Set(), server: new Set(), key: "" }));
      if (key !== undefined) seen.key = key;
      for (const name of keysOf(e)) seen[from].add(name);
      const both = [...seen.tab].find((name) => seen!.server.has(name));
      if (both !== undefined)
        hint(
          `store.${both} came from another tab through jods/persist/local, and also through sync(). An old value can arrive last that way, and the last change is lost. ` +
            'Use the full jods/persist together with sync(): import { persist } from "jods/persist"; ' +
            `persist(localStorage, store, { key: ${JSON.stringify(seen.key)} }).`
        );
    });
  call("addEventListener", target, type, before);
  let stop: () => void;
  try {
    stop = start();
  } catch (err) {
    call("removeEventListener", target, type, before);
    throw err;
  }
  call("addEventListener", target, type, after);
  return () => {
    call("removeEventListener", target, type, before);
    call("removeEventListener", target, type, after);
    stop();
  };
}
