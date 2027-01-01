/**
 * What `jods/live` is in development: the published functions from `./live/index`, with hints for what goes wrong only when
 * several people work at the same time. Who tries it alone does not see it. A wrong hint is worse than none, see index.dev.ts.
 */
import { G } from "./core/store/engine";
import { check, hint, place as at, until } from "./hint.dev";
import type { Op } from "./live/changes";
import { persist as persist0, sync as sync0 } from "./live/index";
export type * from "./live/index";

/** `["tasks", [7], "text"]` as `tasks.7.text` */
const name = (path: any[]): string => path.filter((step) => step !== true && step !== null).flat().join(".");
/** The place of an object, from the copies that it is in. */
const place = (e: any): any[] => (e.up ? [...place(e.up), e.k] : []);

const hints: typeof G.live = {
  sent(ops: Op[]) {
    for (const [, , path, value] of ops) {
      const row = path.at(-1), list = name(path.slice(0, -1));
      if (Array.isArray(row) && typeof row[0] === "number" && row[0] < 1e9)
        hint("id", path, `A new row in ${list} has the id ${row[0]}. Somebody else can give this number to another row at the same time, and then only one of them stays. Better: id: crypto.randomUUID()`);
      if (Array.isArray(value) && value.some((x) => x && typeof x === "object") && new Set(value.map((x) => x?.id ?? value)).size < value.length)
        hint("rows", path, `Not every row in ${name(path)} has an id of its own. So the whole list is one value: when two people change it at the same time, only one change stays. Give each row an id: crypto.randomUUID()`);
    }
  },
  refused(ops: Op[], now) {
    // If somebody else changed it later, it is as it should be
    for (const op of ops) {
      const is = now(op[2]);
      if (!is || is[0] < op[0] || (is[0] === op[0] && is[1] <= op[1])) hint("no", op[2], `The server did not take the change of ${name(op[2])}. It has the value from before again. See canWrite of serve()`);
    }
  },
  twice(to, k, from) {
    const here = [...place(to), k];
    hint("twice", here, `${name(here)} is the same object as ${name(place(from))}. In a store that is saved or shared each place has its own, so it is a copy from now on. Better: keep only the id there`);
  },
};
/** Set in the call: a bundler can leave out what a module does when it loads. */
const begin = (call: string, store: any, second: any, what: string): void => {
  G.live = hints;
  check("live", call, store, typeof second === "string" || typeof second === "function" || !!second?.addEventListener, what);
};
export const persist: typeof persist0 = (store, key, storage) => {
  begin("persist(store, key)", store, key, 'the name that it is saved under, such as "todos"');
  at(String(key), storage);
  const end = until(store, persist0(store, key, storage));
  // jods 6 saved under the key itself, and so did the small jods/persist. A moment later: maybe the app takes it over now
  if (typeof key === "string") setTimeout(() => {
    try {
      const old = JSON.parse((storage || localStorage).getItem(key)!);
      if (Object.keys(old).some((k) => k in store)) hint("old", [key], `There is "${key}" from jods/persist or from jods 6 on this device, and it is not loaded: jods/live saves in another way. How to take it over: https://jods.run/upgrading#saved-data`);
    } catch {} // there is none
  });
  return end;
};
export const sync: typeof sync0 = (store, to) => {
  begin("sync(store, to)", store, to, 'the address of a server, such as "/live", a channel to other tabs, or a function that opens the connection');
  return until(store, sync0(store, to));
};
