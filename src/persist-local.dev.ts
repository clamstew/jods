/** `jods/persist/local` in development. The rules are in `src/index.dev.ts`. */
import { persist as persist0 } from "./persist/local";
import { hint, untracked } from "./dev/hint";
import { watchArrivals } from "./dev/two-ways";

export type * from "./persist/local";

const parse = (text: string | null): any => Object(text ? JSON.parse(text) : 0);

export const persist = ((store: any, keyOrOptions?: any, maybeOptions?: any) => {
  let key = "jods";
  let options: any;
  untracked(() => {
    options = maybeOptions || Object(keyOrOptions);
    const named = [keyOrOptions, options.key].find((name) => typeof name === "string");
    key = named ?? key;
    // It throws. A name or a storage in front is how other libraries have it.
    if (typeof store?.subscribe !== "function")
      hint(
        `persist() of jods/persist/local takes the store first, and no storage. Write: persist(store, ${JSON.stringify(typeof store === "string" ? store : key)}).`
      );
  });
  const start = () => persist0(store, keyOrOptions, maybeOptions);
  return watchArrivals(
    globalThis,
    "storage",
    store,
    "tab",
    (e: StorageEvent) => {
      if (e.key !== key) return [];
      const [was, is] = [parse(e.oldValue), parse(e.newValue)];
      return Object.keys(is).filter(
        (name) =>
          !(name === "version" && options.version !== undefined) && // of the saved text, not of the store
          JSON.stringify(is[name]) !== JSON.stringify(was[name])
      );
    },
    start,
    key
  );
}) as typeof persist0;
