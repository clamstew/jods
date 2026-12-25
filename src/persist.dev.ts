/**
 * `jods/persist` in development: the published `persist()`, with a hint when two
 * stores in one call lose data to each other (#317). Rules: `src/index.dev.ts`.
 *
 * All top-level keys of the stores go into one object. For a key that two of them
 * have, the value of the last store is saved, and the first store gets it.
 *
 * It looks at what is being saved, so `denyList`, `partial` and the other filters
 * have run, and keys that were added later are there too. Values that are the same
 * in each store get no hint: nothing is lost, for example when one follows the other.
 * Nor does a value that a filter or `partial` changed: it can be what the app wants.
 */
import { persist as persist0 } from "./persist/index";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./core/store/subscriber-bag";

export * from "./persist/index";

const said = new Set<string>();
/** As JSON, with sorted keys: the same data can have them in another order. */
const text = (value: unknown) =>
  JSON.stringify([value], (_key, part) =>
    part && typeof part === "object" && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort())
      : part
  );
/** Methods, computed values and undefined are not saved. */
const isData = (value: unknown) => value !== undefined && typeof value !== "function";

function check(saved: any, stores: any[], options: any): void {
  const states = [...new Set(stores)].map((store) => store.getState());
  const keys = Object.keys(saved).filter((key) => {
    if (said.has(key) || !isData(saved[key]) || key.startsWith("Symbol(")) return false;
    if (key === "version" && options.version !== undefined) return false; // persist's own
    const values = states.filter((state) => Object.hasOwn(state, key)).map((state) => state[key]);
    if (values.length < 2 || !isData(values[0])) return false;
    const [first, ...others] = values.filter(isData).map(text);
    const now = text(saved[key]);
    return now !== first && others.includes(now);
  });
  if (!keys.length) return;
  keys.forEach((key) => said.add(key));
  const names = keys.slice(0, 3).map((key) => `"${key}"`).join(", ") + (keys.length > 3 ? ", …" : "");
  console.warn(
    `[jods] persist() got several stores that have ${names} with different values. It saves one value for each key, the one of the last store. After a reload the first store gets it, and the others have their start value. Give the key another name in the store where it is new: what is already saved still loads. Or give each store its own persist() and key: persist(storage, a, { key: "a" }) and persist(storage, b, { key: "b" }). Then what is saved under the old key is not loaded.`
  );
}

export const persist = ((storage: any, stores: any, options: any = {}) => {
  if (
    Array.isArray(stores) &&
    options &&
    [Object.prototype, null].includes(Object.getPrototypeOf(options)) && // an instance can have private fields
    !("serialize" in options) // one of the app may leave a key out
  ) {
    const serialize = (state: any) => {
      const json = JSON.stringify(state);
      const reader = getCurrentSubscriber();
      setCurrentSubscriber(null);
      try {
        check(state, stores, options);
      } catch {
        // A value that cannot be looked at gets no hint
      } finally {
        setCurrentSubscriber(reader);
      }
      return json;
    };
    // Not a copy: the app can change its options later, or have getters in them
    options = new Proxy(options, {
      get: (target, name) => (name === "serialize" ? serialize : target[name]),
    });
  }
  return persist0(storage, stores, options);
}) as typeof persist0;
