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
import { bare, G, storeOf, top, untracked as quietly, valueAt } from "./core/store/engine";

export { flush, isComputed, json, listOf } from "./index";
export type { ListOf, Row } from "./index";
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
  if (!w.on || w.late) return; // late: it has not drawn yet, for example because it waits for a frame
  untracked(() => {
    for (let i = 0; i < w.l.length; i += 3) {
      const [from, key, at] = w.l.slice(i, i + 3);
      if (!(from.v(key) > at)) continue;
      return hint(
        `${w.d ? "A subscriber" : "render()"} changes ${typeof key === "string" ? `"${key}", which it also reads` : "what it reads"}, each time it runs. ` +
          "It ran twice and then stopped, so it has not seen its last change. Write it only when it has to change." 
      );
    }
    if (w.o) hint("render() asks for a new drawing each time it runs: with this.update(), or by setting an attribute of observedAttributes. It ran twice and then stopped.");
  });
};

const homes = new WeakMap<object, any[]>(); // homes: which stores have given out this object
/** Where an object is in a store: `cards[1]`. */
const where = (s: any, o: object): string | undefined => {
  const seen = new Set(), look = (x: any, at: string): string | undefined => {
    if (x === o) return at;
    if (typeof x !== "object" || !x || seen.has(x) || storeOf(x)) return;
    seen.add(x);
    for (const k of Object.keys(x)) {
      const found = look(valueAt(x, k), Array.isArray(x) ? `${at}[${k}]` : at ? `${at}.${k}` : k);
      if (found) return found;
    }
  };
  return look(s.x.o, "");
};
/** An object that is in two stores: the one that does not write shows the old state, and does not save the new one. */
function watchHomes(s: any): void {
  const { wrap } = s;
  s.wrap = (o: any) => {
    const x = wrap(o), from = typeof x === "object" && x ? bare(x) : x;
    if (typeof x === "object" && from !== x && !storeOf(x)) {
      const all = homes.get(from);
      if (!all) homes.set(from, [s]);
      else if (!all.includes(s)) all.push(s);
    }
    return x;
  };
  // Before each write
  (s.i ||= new Set()).add(({ o, s }: any) => {
    const all = homes.get(o);
    if (!all?.[1]) return;
    homes.set(o, [s]); // this is looked for once
    untracked(() => {
      const here = where(s, o), other = all.map((x) => top(x) !== top(s) && where(x, o)).find(Boolean);
      if (here && other)
        hint(`One object is in two stores, as "${here}" and as "${other}". It is changed through the first one, and the second one does not hear of that. Keep only the id there, or a copy.`);
    });
  });
}

export const store = ((initial: any) => {
  untracked(() => checkRoot(initial));
  const made = store0(initial);
  untracked(() => watchHomes(storeOf(made)));
  return made;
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
    if (typeof target === "function" && typeof callback !== "function" && !storeOf(target))
      hint("onUpdate() takes the store first: onUpdate(store, () => ...).");
    else if (bare(target) === target)
      hint("onUpdate() got something that is not a store, so it hears only of what its function reads. Make one with store({ ... }), and pass that.");
    // In 4.x the function got the state. One that saves `JSON.stringify(state)` would save the word "undefined" now, without an error.
    if (typeof callback === "function" && callback.length)
      hint("The function of onUpdate() gets no arguments since 5.0. Read from the store itself: onUpdate(counter, () => console.log(counter.count)).");
  });
  return onUpdate0(target, callback);
}) as typeof onUpdate0;
