/** What the development build of `jods/live` uses. */
import { NODE } from "./core/store/engine";

const said = new Set<string>();
/** Once for each kind of place: the thousandth row has nothing new to say. */
export const hint = (kind: string, path: any[], text: string): void => {
  const key = [kind, ...path.filter((step) => typeof step === "string")].join(".");
  if (said.has(key)) return;
  said.add(key);
  console.warn("[jods] " + text);
};
/** The published functions throw here too, only without a text that helps. */
export const check = (call: string, store: any, second: boolean, what: string): void => {
  // In jods 6 the store came second in some of them
  if (!store?.[NODE]) throw TypeError(`[jods] ${call}: the first argument has to be a store.`);
  if (!second) throw TypeError(`[jods] ${call}: the second argument has to be ${what}.`);
};
export const place = (key: string, storage: any): void => {
  if (storage && !storage.getItem) hint("place", [key], "persist(store, key, storage): the third argument is a place such as sessionStorage, so nothing is saved now. There are no options: what should not be saved goes into a store of its own.");
};
