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
  onUpdate as onUpdate0,
  store as store0,
} from "./index";
import { api, bare, G, untracked as quietly } from "./core/store/engine";

export { diff, isComputed, json } from "./index";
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
  quietly(() => {
    try {
      check();
    } catch {
      // A value that cannot be looked at gets no hint
    }
  });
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

// The core calls this after a subscriber changed what it reads, so that it ran a second time.
G.hint = (w) => {
  if (!w.on || G.gen === w.g) return;
  untracked(() => {
    for (let i = 0; i < w.l.length; i += 3) {
      const [from, key, seen] = w.l.slice(i, i + 3);
      if (Object.is(from.v(key), seen)) continue;
      return hint(
        `A subscriber changes ${typeof key === "string" ? `"${key}", which it also reads` : "what it reads"}, each time it runs. ` +
          "It ran twice and then stopped, so it has not seen its last change. Write it only when it has to change." 
      );
    }
  });
};

/**
 * 6.0 Change 1: Slot / MOVED broad wakes go away. Warn when this run would not
 * happen after that, and the callback did not read inside the object it took.
 * Fine-grained reads (s.rows[0].n) and whole-store / json / getState stay quiet.
 *
 * `saw` notes nested reads that Slot skipped. Do not use slot.in here: a Slot can
 * still be lazy (empty WeakSet) on the first write that wakes it.
 */
function underRootKey(n: any, slot: any): boolean {
  let at = n;
  while (at.up && at.up !== at.s.x) at = at.up;
  return !!at.up && at.up === slot.s.x && at.at === slot.k;
}

/** True when the last run read a property on an object nested under a Slot root. */
function readInside(w: { l: any[]; saw?: any[] }): boolean {
  const saw = w.saw;
  if (!saw?.length) return false;
  for (let i = 0; i < w.l.length; i += 3) {
    const slot = w.l[i];
    if (!(slot.in && typeof slot.k === "string")) continue;
    for (let j = 0; j < saw.length; j += 3) {
      const n = saw[j],
        k = saw[j + 1];
      if (typeof k === "symbol" || !underRootKey(n, slot)) continue;
      // Nested under the Slot root value (not the root value node itself).
      if (n.up && n.up !== slot.s.x) return true;
    }
  }
  return false;
}

/** True when 6.0 would still wake: they noted this write on `saw`. */
function sawCovers(w: { saw?: any[] }, written?: any, key?: PropertyKey): boolean {
  const saw = w.saw;
  if (!saw?.length || !written) return false;
  for (let i = 0; i < saw.length; i += 3) {
    if (saw[i] !== written) continue;
    if (key == null || saw[i + 1] === key) return true;
  }
  return false;
}

G.legacy = (w, written, key) => {
  if (!w.on || readInside(w) || sawCovers(w, written, key)) return;
  hint(
    "In jods 6.0, onUpdate() and subscribe() only re-run for properties read synchronously during the callback. " +
      "Read the properties you need in the callback, use json(store), or read nothing for whole-store updates."
  );
};

// onUpdate() ends here too. In 4.x the function got the state. One that saves `JSON.stringify(state)` would
// save the word "undefined" now, without an error.
const { subscribe } = api;
api.subscribe = (s, fn, options) => {
  if (typeof fn === "function" && fn.length)
    hint("The function of onUpdate() and subscribe() gets no arguments since 5.0. Read from the store itself: onUpdate(counter, () => console.log(counter.count)).");
  return subscribe(s, fn, options);
};

export const store = ((initial: any) => {
  untracked(() => checkRoot(initial));
  return store0(initial);
}) as typeof store0;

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
      hint("onUpdate() takes the store first: onUpdate(store, () => ...).");
    else if (bare(target) !== target && !target.subscribe) // part of a store
      hint("onUpdate() got a part of a store, so it runs once and never again. Pass the store itself: onUpdate(store, ...).");
    else if (target && !target.subscribe)
      hint("onUpdate() got something that is not a store, so it runs once and never again. Make one with store({ ... }), and pass that.");
  });
  return onUpdate0(target, callback);
}) as typeof onUpdate0;
