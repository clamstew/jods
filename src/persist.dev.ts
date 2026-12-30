/**
 * What `jods/persist` is in development: the published function from `./persist/index`, with errors that say what to write.
 * A wrong hint is worse than none, see index.dev.ts.
 */
import { check, place, until } from "./hint.dev";
import { persist as persist0 } from "./persist/index";

export const persist: typeof persist0 = (store, key, storage) => {
  check("persist", "persist(store, key)", store, typeof key === "string", 'the name that it is saved under, such as "todos"');
  place(key, storage);
  return until(store, persist0(store, key, storage));
};
