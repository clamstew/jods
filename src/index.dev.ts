/**
 * What `jods` is in development: the published functions from `./index`, with
 * hints for calls that would do nothing and say nothing. Bundlers pick it
 * through the `development` export condition.
 *
 * It imports the same core as every other entry instead of having its own, so
 * stores made here and stores made anywhere else are the same thing.
 *
 * Two rules. Nothing here may change what a call does: no extra subscription,
 * run, error or property (`pnpm fuzz 60 --dev` compares). And a wrong hint is
 * worse than none: if a check can be wrong for code that works, leave it out.
 */
import {
  computed as computed0,
  isComputed,
  json as json0,
  onUpdate as onUpdate0,
  store as store0,
} from "./index";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "./core/store/subscriber-bag";
import { STORE_CTX } from "./core/store/store-meta";
import { watchSharedRows } from "./shared-rows.dev";

export { diff, isComputed } from "./index";
export type * from "./index";

const said = new Set<string>();
/** Say it once, not once per render. */
function hint(text: string): void {
  if (said.has(text)) return;
  said.add(text);
  console.warn("[jods] " + text);
}

/** Look at a value without making the running reader follow it. */
function untracked(check: () => void): void {
  const reader = getCurrentSubscriber();
  setCurrentSubscriber(null);
  try {
    check();
  } catch {
    // A value that cannot be looked at gets no hint
  } finally {
    setCurrentSubscriber(reader);
  }
}

function checkRoot(value: any): void {
  if (Array.isArray(value))
    return hint(
      "store() got an array, so push() and the other array methods are missing. Put it under a key: store({ items: [...] })."
    );
  const type =
    value === null
      ? "null"
      : typeof value !== "object"
        ? typeof value
        : [Map, Set, Date, Promise].find((type) => value instanceof type)?.name;
  // With keys of its own it can work as a store
  if (!type || (value && typeof value !== "string" && Object.keys(value).length)) return;
  hint(
    `store() needs an object with keys, but got ${type}. For example: store({ count: 0 }).` +
      (type === "Promise" ? " Await it first." : "") +
      (type === "function" ? " Call the function first." : "")
  );
}

/**
 * For `src/element/old-values.ts`: `render()` reads all of a store that its
 * element does not declare. Only an element of a development build has `nd`.
 */
function noteRead(ctx: any, got?: unknown): void {
  const reader: any = getCurrentSubscriber();
  if (ctx && !ctx.cbMap.has(reader)) reader.nd.set(ctx, got ?? reader.nd.get(ctx)); // cbMap: callbackToSubscriber
}
const isWatched = (): boolean => !!(getCurrentSubscriber() as any)?.nd;

export const store = ((initial: any) => {
  untracked(() => checkRoot(initial));
  const made = store0(initial);
  untracked(() => watchSharedRows(made));
  // getState() and toJSON() go through all signals, and nobody else in a render()
  const ctx = (made as any)[STORE_CTX];
  const all = ctx.signals[Symbol.iterator];
  ctx.signals[Symbol.iterator] = function () {
    if (isWatched()) noteRead(ctx);
    return all.call(this);
  };
  return made;
}) as typeof store0;

export const json = ((value: any) => {
  const copy = json0(value);
  if (isWatched()) noteRead(value?.[STORE_CTX], copy);
  return copy;
}) as typeof json0;

/**
 * Does the source make an object with this key: `() => ({ rows })`? It is not run
 * to find out. Without a match there is no hint: libraries ask any function for
 * keys such as `then` or `nodeType`.
 */
function makesKey(source: any, key: string): boolean {
  return (
    typeof source === "function" && // computed(5) has its own hint
    /^[\w$]+$/.test(key) &&
    new RegExp(`[{,]\\s*(get\\s+)?${key.replace(/\$/g, "\\$")}\\s*[,:}(]`).test(
      Function.prototype.toString.call(source)
    )
  );
}

/**
 * Other libraries have `.value`. Here it is undefined, which shows as nothing.
 * As the prototype, this sees the read and leaves the computed as it is:
 * `"value" in total` is still false.
 */
const computedProto = new Proxy(Object.create(Object.getPrototypeOf(computed0)), {
  get(target, key, receiver) {
    if (typeof key === "string" && !(key in target) && isComputed(receiver)) {
      if (key === "value")
        hint("A computed has no .value. Call it: total(), not total.value. As a key of a store it is a plain read: store.total.");
      else if (makesKey((receiver as any).fn, key)) // fn: what computed() was given
        hint(`A computed is a function, so its .${key} is undefined. Call it: view().${key}, not view.${key}. As a key of a store it is a plain read: store.view.${key}.`);
    }
    return Reflect.get(target, key, receiver);
  },
});

export const computed = ((fn: any) => {
  if (typeof fn !== "function")
    hint(`computed() needs a function, but got ${fn === null ? "null" : typeof fn}. For example: computed(() => cart.price * 2).`);
  return Object.setPrototypeOf(computed0(fn), computedProto);
}) as typeof computed0;

export const onUpdate = ((target: any, callback: any) => {
  untracked(() => {
    if (typeof target === "function" && typeof callback !== "function" && !target.subscribe)
      hint("onUpdate() takes the store first: onUpdate(store, (state) => ...).");
    else if (target?.__isProxy === true && !target.subscribe) // __isProxy: part of a store
      hint("onUpdate() got a part of a store, so it runs once and never again. Pass the store itself: onUpdate(store, ...).");
  });
  return onUpdate0(target, callback);
}) as typeof onUpdate0;
