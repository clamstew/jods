// Saving, undo and other tabs, all from one thing: snapshots of plain data that share what is equal.
// `merge(live, from, to)` makes the live data change in the way `from` became `to`. A load, the change of
// another tab, an undo and a redo are the same call with other snapshots.

import { dev, draw, looks, seen, soon, type Look } from "./draw";

const isObject = (value: unknown): value is Record<string, any> => typeof value === "object" && value !== null;

const isPlain = (value: object): boolean => Array.isArray(value) || {}.toString.call(value) === "[object Object]";
export const equal = (a: any, b: any): boolean => {
  if (a === b) return true;
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((one, i) => equal(one, b[i]));
  let more = 0;
  for (const key in a) if (more++, !(key in b) || !equal(a[key], b[key])) return false;
  if (!more && !isPlain(a)) return false; // a Map has no keys either
  for (const _ in b) more--;
  return !more;
};
const map = (value: any, fn: (one: any, key: any) => any): any =>
  Array.isArray(value) ? value.map(fn) : Object.fromEntries(Object.entries(value).map(([key, one]) => [key, fn(one, key)]));
/** Not `structuredClone`: equal things in a snapshot are often one object, and the live data needs one for each place. */
const clone = (value: any): any => (isObject(value) ? map(value, clone) : value);

const copies = new WeakMap<object, any>();
/** A copy of `live`. What is equal to `old`, or to the last copy, is that same object. So steps for undo share what they can, and `===` finds a change. */
export const snap = (live: any, old?: any): any => {
  if (equal(live, old)) return old;
  if (isObject(live) ? !isPlain(live) : typeof live === "function" || (typeof live === "number" && !isFinite(live)))
    throw new TypeError(`keep: only plain data can be saved, not ${isObject(live) ? live.constructor.name : live}`);
  if (!isObject(live)) return live;
  const last = copies.get(live) ?? old;
  if (equal(live, last)) return last;
  const copy = map(live, (one, key) => snap(one, last?.[key]));
  copies.set(live, copy);
  return copy;
};

/** Things in a list are found by their `id`. A text or a number is its own id. */
const id = (one: any): unknown => (!isObject(one) ? one : isObject(one.id) ? undefined : one.id);
const byId = (list: any[]) => new Map(list.map((one) => [id(one), one]));

/**
 * Without `force`, what has changed here meanwhile stays.
 * Things that are still there keep being the same objects, so a function that holds one goes on with it.
 */
export const merge = (live: any, from: any, to: any, force?: boolean): any => {
  if (from === to) return live;
  const lists = [live, from, to].filter(Array.isArray).length;
  if (lists === 3) {
    const here = byId(live), before = byId(from), after = byId(to);
    if (here.size === live.length && before.size === from.length && after.size === to.length && !here.has(undefined) && !after.has(undefined)) {
      const leaves = (one: any) => before.has(id(one)) && (force || equal(one, before.get(id(one))));
      const moved = from.length !== to.length || to.some((one: any, i: number) => id(one) !== id(from[i]));
      const next: any[] = [];
      for (const one of moved ? to : live) {
        const key = id(one);
        if (here.has(key)) next.push(after.has(key) ? merge(here.get(key), before.get(key), after.get(key), force) : one);
        else if (!before.has(key)) next.push(clone(one));
      }
      // What is only here keeps its place behind the one before it.
      if (moved) live.forEach((one: any, i: number) => after.has(id(one)) || leaves(one) || next.splice(next.indexOf(live[i - 1]) + 1, 0, one));
      live.length = 0;
      for (const one of next) live.push(one);
      return live;
    }
  } else if (!lists && isObject(live) && isObject(from) && isObject(to)) {
    for (const key of Object.keys({ ...from, ...to }))
      if (!(key in to)) (force || equal(live[key], from[key])) && delete live[key];
      else if (key in live || !(key in from)) live[key] = merge(live[key], from[key], to[key], force);
    return live;
  }
  if (force || equal(live, from)) return clone(to);
  if (dev && isObject(live)) console.warn("keep: two tabs changed the same list, and one change is lost. Give each thing in it an `id` of its own");
  return live;
};

/** `value` in the shape of `like`: what is missing comes from there, and what is wrong is `undefined`, or leaves its list. */
const fit = (value: any, like: any, wrong: () => void): any => {
  if (value === undefined) return clone(like);
  if (!isObject(like)) return like == null || typeof value === typeof like ? value : wrong();
  if (!isObject(value) || Array.isArray(value) !== Array.isArray(like)) return wrong();
  if (Array.isArray(like)) return like.length ? value.map((one: any) => fit(one, like[0], wrong)).filter((one: any) => one !== undefined) : value;
  value = { ...value };
  for (const key in like) if ((value[key] = fit(value[key], like[key], wrong)) === undefined) return;
  return value;
};

// Typing into a field is one step for undo, from the first letter until the field is left. A slider is, too.
let field: EventTarget | null, typing: object, listens = false;
const listen = (): void => {
  if (listens) return;
  listens = true;
  const leave = (): void => void (field = null);
  addEventListener("input", ({ target }) => {
    if (field !== target) (field = target), (typing = {});
    seen.typed = typing;
  }, true);
  addEventListener("change", leave, true);
  addEventListener("focusout", leave, true);
  addEventListener("pagehide", draw);
};

export type Kept = {
  undo(): void;
  redo(): void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Why the last change is not saved, for example because the storage is full. */
  readonly error: unknown;
};
export type KeepOptions<T> = {
  /** Remember each change, for `undo()` and `redo()`. */
  undo?: boolean;
  /** An example of the data, with one thing in each list. What was saved and does not look like it is not used. */
  like?: Partial<T>;
};

/**
 * Keeps `data` in localStorage, also when another tab changes it. Change it like any object, for example
 * `list.items.push(item)`. Give things in lists an `id`.
 */
export function keep<T extends object>(data: T, key: string, { undo, like }: KeepOptions<T> = {}): Kept {
  type Step = [from: any, to: any];
  const past: Step[] = [], future: Step[] = [], start = snap(data);
  /** now: the data at the last look. base: what the storage and this tab last agreed on. */
  let now = start, base = start, text: string | null = null, tried: any, last: object | null = null, error: unknown;
  const shape = { ...JSON.parse(JSON.stringify(start), (_, value) => (Array.isArray(value) ? [] : value)), ...like };

  const load = (): void => {
    const found = localStorage.getItem(key);
    if (found === text || found === null) return;
    let saved: any, damaged = false;
    const wrong = (): void => void (damaged = true);
    try {
      saved = JSON.parse(found);
      if (!isObject(saved) || Array.isArray(saved)) saved = wrong();
      else for (const key in shape) saved[key] = saved[key] === undefined ? start[key] : fit(saved[key], shape[key], wrong) ?? start[key];
    } catch {
      wrong();
    }
    if (damaged) {
      // The next save writes over it, so it goes to another place first.
      if (dev) console.warn(`keep: a part of "${key}" is damaged and not used. All of it is now in "${key} (damaged)"`);
      localStorage.setItem(key + " (damaged)", found);
    }
    text = found;
    if (!saved) return;
    saved = snap(saved, base);
    const step = last && past.at(-1), before = step && merge(clone(step[1]), base, saved, true);
    merge(data, base, saved);
    now = snap(data, now);
    // While someone types, both ends of that step get the change of the other tab: undo must not take it back.
    if (step) (step[0] = now), (step[1] = snap(before));
    base = equal(saved, now) ? now : saved; // is there something of this tab that is left to save?
    seen.change = true;
  };
  const save = (): void => {
    try {
      load(); // another tab may have written since: take that in first
      if (now === base || now === tried) return;
      tried = now;
      const next = JSON.stringify(now);
      localStorage.setItem(key, next);
      text = next;
      base = now;
      error = undefined;
    } catch (problem) {
      if (dev && !error) console.warn(`keep: "${key}" is not saved`, problem);
      error = problem;
    }
  };
  /** Records what has changed since the last look. */
  const record = (): void => {
    const next = snap(data, now), { typed } = seen;
    if (next === now) return;
    if (undo) {
      if (typed && typed === last) past.at(-1)![0] = next;
      else past.push([next, now]);
      if (past.length > 1000) past.shift();
      future.length = 0;
      last = typed;
    }
    now = next;
  };
  const go = (steps: Step[], back: Step[]): void => {
    record();
    const step = steps.pop(), was = now;
    if (!step) return;
    merge(data, step[0], step[1], true);
    now = snap(data, now);
    back.push([now, was]); // the way back restores what was really there
    last = null;
    draw();
  };

  listen();
  save();
  const look: Look = { run() {
    record();
    // A letter is on the page first. It is saved at the next look, a few milliseconds later.
    if (now !== base && now !== tried && !seen.typed) save();
  } };
  let told = false;
  if (dev) look.after = () => {
    if (told || equal(data, now)) return;
    told = true;
    reportError(new Error(`keep: a view has changed "${key}", for example with sort() or reverse(). Use toSorted() or toReversed() there`));
  };
  looks.add({ deref: () => look });
  addEventListener("storage", (event) => {
    if (event.key !== key) return;
    record();
    save();
    draw();
  });
  soon();
  return {
    undo: () => go(past, future),
    redo: () => go(future, past),
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    get error() { return error; },
  };
}
