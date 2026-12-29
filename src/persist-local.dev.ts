/**
 * `jods/persist/local` in development: the published `persist()`, which throws
 * for wrong arguments, and says the right call first. Rules: `src/index.dev.ts`.
 */
import { storeOf } from "./core/store/engine";
import { persist as persist0 } from "./persist/local";

export type * from "./persist/local";

export const persist = ((store: any, keyOrOptions?: any, options?: any) => {
  try {
    return persist0(store, keyOrOptions, options);
  } catch (err) {
    if (!storeOf(store)) {
      // The name can come first, or a storage, as in other libraries and `jods/persist`
      const key = [store, keyOrOptions, options?.key].find((name) => typeof name == "string");
      console.warn(
        `[jods] persist() of jods/persist/local takes the store first, and no storage. Write: persist(store, ${JSON.stringify(key ?? "jods")}).`
      );
    }
    throw err;
  }
}) as typeof persist0;
