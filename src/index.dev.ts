/**
 * What `jods` is in development: the published functions from `./index`, with
 * hints for calls that would do nothing and say nothing. Bundlers pick it
 * through the `development` export condition.
 *
 * It imports the same core as every other entry instead of having its own, so
 * stores made here and stores made anywhere else are the same thing. Nothing
 * here may change what a call does: only warn, or name the fix in an error that
 * is thrown anyway.
 *
 * A wrong hint is worse than none. If a check cannot be sure, leave it out.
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
import { STORE_CTX, STORE_GEN } from "./core/store/store-meta";

export { diff, isComputed } from "./index";
export type * from "./index";

/** Long enough for an element that paints in the next animation frame. */
const WAIT = 100;

const said = new Set<string>();
/** Say it once, not once per render or per element of the same kind. */
function hint(text: string): void {
  if (said.has(text)) return;
  said.add(text);
  console.warn("[jods] " + text);
}

function later(fn: () => void): void {
  const timer: any = setTimeout(fn, WAIT);
  timer?.unref?.(); // Node: do not keep the process open for a hint
}

// ---- store() ----

function checkRoot(value: unknown): void {
  if (Array.isArray(value))
    return hint(
      "store() got an array, so push() and the other array methods are missing. Put it under a key: store({ items: [...] })."
    );
  const type =
    value === null
      ? "null"
      : typeof value !== "object"
        ? typeof value
        : value instanceof Map || value instanceof Set || value instanceof Date || value instanceof Promise
          ? value.constructor.name
          : "";
  if (type)
    hint(
      `store() needs an object with keys, but got ${type}. For example: store({ count: 0 }).` +
        (type === "Promise" ? " Await it first." : "") +
        (type === "function" ? " Call the function first." : "")
    );
}

/** The error for `store.total = 3` is thrown anyway. Let it name the fix. */
function nameComputed(key: string, fn: any): void {
  if (Object.hasOwn(fn, "set") || !Object.isExtensible(fn)) return;
  Object.defineProperty(fn, "set", {
    configurable: true,
    get() {
      throw new TypeError(
        `"${key}" is computed, so it cannot be set. Change the values it reads, or give it a new computed().`
      );
    },
    set(value) {
      Object.defineProperty(fn, "set", { value, configurable: true, writable: true });
    },
  });
}

/** Readers of a root key, each with something that is replaced when it runs again. */
function readersOf(ctx: any, key: string): Map<any, unknown> {
  const readers = new Map<any, unknown>();
  for (const sub of ctx.signals.get(key)?.[0].subscribers || []) readers.set(sub, sub._fx);
  for (const [sub, deps] of ctx.sd) if (deps.has(key)) readers.set(sub, deps);
  return readers;
}

const CHANGES = [
  [Map, ["set", "delete", "clear"], "set"],
  [Set, ["add", "delete", "clear"], "add"],
  [
    Date,
    Object.getOwnPropertyNames(Date.prototype).filter((name) => /^set/.test(name)),
    "setTime",
  ],
] as const;

/**
 * Follow a Map, Set or Date under a root key. Changing it in place is only a
 * mistake when something has read it and does not run again, so look at that.
 */
function watchInPlace(ctx: any, key: string, value: any): void {
  const kind = CHANGES.find(([type]) => Object.getPrototypeOf(value) === type.prototype);
  if (!kind || !Object.isExtensible(value) || Object.hasOwn(value, kind[2])) return;
  const name = kind[0].name;
  for (const method of kind[1]) {
    const original = value[method];
    Object.defineProperty(value, method, {
      configurable: true,
      writable: true,
      value(...args: unknown[]) {
        const state = () => [Number(value), value.size, value.get?.(args[0])];
        const before = state();
        const result = original.apply(value, args);
        if (state().some((part, i) => !Object.is(part, before[i]))) {
          const gen = ctx[STORE_GEN];
          const readers = readersOf(ctx, key);
          if (readers.size)
            later(() => {
              if (ctx[STORE_GEN] !== gen || ctx.signals.get(key)?.[0]() !== value) return;
              const now = readersOf(ctx, key);
              for (const [sub, run] of readers)
                if (now.has(sub) && now.get(sub) === run)
                  return hint(
                    `store.${key} is a ${name}, and ${method}() changed it without telling the store, so what reads it is out of date. ` +
                      (name === "Date"
                        ? `Assign a new one: store.${key} = new Date(...).`
                        : `Use a plain ${name === "Map" ? "object" : "array"}, or assign a copy: store.${key} = new ${name}(...).`)
                  );
            });
        }
        return result;
      },
    });
  }
}

export const store = ((initial: any) => {
  checkRoot(initial);
  const made: any = store0(initial);
  if (initial && typeof initial === "object" && !Array.isArray(initial))
    for (const key of Object.keys(initial)) {
      // Not `initial[key]`: that would run a getter
      const value = Object.getOwnPropertyDescriptor(initial, key)?.value;
      if (isComputed(value)) nameComputed(key, value);
      else if (value && typeof value === "object") watchInPlace(made[STORE_CTX], key, value);
    }
  return made;
}) as typeof store0;

// ---- json() in render() ----

/** Run `read` so that a change to what it reads calls `fn`. */
function follow(fn: () => void, read: () => void): void {
  const outer = getCurrentSubscriber();
  setCurrentSubscriber(fn);
  try {
    read();
  } finally {
    setCurrentSubscriber(outer);
  }
}

/**
 * `json()` does not make an element follow what it copied. That is fine when
 * the element paints again for another reason, so wait for a change and look.
 *
 * `paint` is the element's tracker. `jods/element` adds two fields to it in
 * development: `el`, and `runs`, how often it painted.
 */
function watchPaint(
  paint: any,
  subject: object,
  read: () => void,
  stop: (fn: () => void) => void,
  text: string
): void {
  const armed: Set<object> = (paint.armed ||= new Set());
  if (said.has(text) || armed.has(subject)) return;
  armed.add(subject);
  const changed = () => {
    if (!armed.delete(subject)) return;
    stop(changed);
    const { el, runs } = paint;
    later(() => {
      if (paint.runs === runs && el._subs?.u === paint) hint(text);
    });
  };
  follow(changed, read);
}

export const json = ((source: any) => {
  const result = json0(source);
  const paint: any = getCurrentSubscriber();
  if (!paint?.el || !source || typeof source !== "object") return result;
  const tag = `<${paint.el.localName}>`;
  const ctx = source[STORE_CTX];
  if (ctx)
    watchPaint(
      paint,
      source,
      () => json0(source),
      (fn) => {
        for (const signal of [...ctx.signals.values(), ctx.ks])
          signal?.[0].subscribers.delete(fn);
      },
      `${tag} did not paint again after a change, because json(store) in render() does not follow the store. Read the keys you show (store.count), or set store = myStore on the element.`
    );
  else if (Object.getPrototypeOf(source) === Object.prototype && !source.__isProxy) // __isProxy: part of a store
    for (const key of Object.keys(source)) {
      const fn: any = Object.getOwnPropertyDescriptor(source, key)?.value;
      if (isComputed(fn))
        watchPaint(
          paint,
          fn,
          () => void (fn as any)(),
          (changed) => (fn as any).subscribers.delete(changed),
          `${tag} did not paint again after a change, because json() in render() does not follow the computed "${key}". Call it instead: ${key}().`
        );
    }
  return result;
}) as typeof json0;

// ---- computed() and onUpdate() ----

export const computed = ((fn: any) => {
  if (typeof fn !== "function")
    hint(`computed() needs a function, but got ${fn === null ? "null" : typeof fn}. For example: computed(() => cart.price * 2).`);
  const made = computed0(fn);
  // Other libraries have `.value`. Here it would be undefined, which shows as nothing.
  Object.defineProperty(made, "value", {
    configurable: true,
    get: () =>
      hint("A computed has no .value. Call it: total(), not total.value. As a key of a store it is a plain read: store.total."),
    set: (value) =>
      void Object.defineProperty(made, "value", { value, configurable: true, writable: true, enumerable: true }),
  });
  return made;
}) as typeof computed0;

export const onUpdate = ((target: any, callback: any) => {
  if (typeof target === "function" && typeof callback !== "function")
    hint("onUpdate() takes the store first: onUpdate(store, (state) => ...).");
  else if (target?.__isProxy) // __isProxy: part of a store
    hint("onUpdate() got a part of a store, so it runs once and never again. Pass the store itself: onUpdate(store, ...).");
  return onUpdate0(target, callback);
}) as typeof onUpdate0;
