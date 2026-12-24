/** `jods/persist/local` in development. See `src/index.dev.ts`: hints only, the module itself is the published one. */
import { persist as persist0 } from "./persist/local";
import { hint } from "./dev/hint";
import { uses } from "./dev/two-ways";

export type * from "./persist/local";

export const persist = ((store: any, keyOrOptions?: any, maybeOptions?: any) => {
  const options = maybeOptions || Object(keyOrOptions);
  const key = [keyOrOptions, options.key, "jods"].find((name) => typeof name === "string");
  if (typeof store?.subscribe !== "function") {
    // Throws below. A name or a storage in front is how other libraries order it.
    const name = typeof store === "string" ? store : key;
    hint(
      `persist() of jods/persist/local takes the store first, and no storage. Write: persist(store, ${JSON.stringify(name)}).`
    );
  }
  const stop = persist0(store, keyOrOptions, maybeOptions);
  try {
    if (!globalThis.localStorage) return stop;
  } catch {
    return stop; // blocked, so nothing is saved
  }
  const { include, exclude, version } = options;
  const done = uses(store, "local", {
    key,
    covers: (name) =>
      include?.includes(name) !== false &&
      !exclude?.includes(name) &&
      !(version != null && name === "version"),
  });
  return () => {
    done();
    stop();
  };
}) as typeof persist0;
