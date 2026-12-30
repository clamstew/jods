/** What the development builds of `jods/persist` and `jods/live` share. */
import { G, NODE } from "./core/store/engine";

const said = new Set<string>();
/** Once for each kind of place: the thousandth row has nothing new to say. */
export const hint = (kind: string, path: any[], text: string): void => {
  const key = [kind, ...path.filter((step) => typeof step === "string")].join(".");
  if (said.has(key)) return;
  said.add(key);
  console.warn("[jods] " + text);
};
/** The published functions throw here too, only without a text that helps. `from`: the entry that is used. */
export const check = (from: "persist" | "live", call: string, store: any, second: boolean, what: string): void => {
  // In jods 6 the store came second in some of them
  if (!store?.[NODE]) throw TypeError(`[jods] ${call}: the first argument has to be a store.`);
  if (!second) throw TypeError(`[jods] ${call}: the second argument has to be ${what}.`);
  const kept = (G.kept ||= new WeakMap()), { s } = store[NODE];
  if ((kept.get(s) || from) !== from) throw TypeError(`[jods] ${call}: this store is used with jods/persist and with jods/live. Then what was changed without a connection would be gone after a reload. For a store that is shared, take both from one: import { persist, sync } from "jods/live"`);
  kept.set(s, from);
};
/** The same function. When it has ended, the store can be used with the other entry: an app can begin to share later. */
export const until = <T extends () => void>(store: any, end: T): T => new Proxy(end, { apply(to) {
  G.kept!.delete(store[NODE].s);
  to();
} });
export const place = (key: string, storage: any): void => {
  if (storage && !storage.getItem) hint("place", [key], "persist(store, key, storage): the third argument is a place such as sessionStorage, so nothing is saved now. There are no options: what should not be saved goes into a store of its own.");
};
