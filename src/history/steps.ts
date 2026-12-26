import { bare, G, isPlain, wake } from "../core/store/engine";
import { isObj } from "../diff/walk";
import type { DiffResult } from "../types";

/**
 * What one write changed: each object that was written, with its node and a copy of what it had before.
 * swap() gives that back, and keeps what was there instead. So the same step goes back and forward,
 * and an object stays the same object.
 */
export type Step = Map<object, [node: any, was: any]>;

const at = (o: any, k: PropertyKey) => Object.getOwnPropertyDescriptor(o, k)?.value; // without running a getter

// A toJSON() can throw. That is no reason to stop the write.
const text = (v: any): any => {
  try {
    return JSON.stringify(v);
  } catch {
    return v;
  }
};

/** A copy of the object itself, not of what is in it. A getter stays one. */
export const copy = (o: any): any =>
  Array.isArray(o) ? o.slice() : Object.create(Object.getPrototypeOf(o), Object.getOwnPropertyDescriptors(o));

/** Adds a step to one before it: of two copies of an object, the older one counts. */
export const join = (to: Step | undefined, from: Step = new Map()): Step => {
  if (to) for (const [o, had] of from) if (!to.has(o)) to.set(o, had);
  return to!;
};

/** Several steps as one. */
export const sum = (...steps: Step[]): Step => steps.reduce(join, new Map());

/** Gives each object in `step` what it had. Without `tell` nobody hears of it. */
export const swap = (step: Step, tell?: boolean): void => {
  for (const [o, [n, to]] of step as Map<any, any>) {
    if (tell) G.note!(n);
    const was = copy(o), list = Array.isArray(o), other = text(Object.keys(was)) !== text(Object.keys(to));
    step.set(o, [n, was]);
    if (list) {
      o.length = 0;
      for (const v of to) o.push(v);
    } else {
      if (other) for (const k in was) delete o[k]; // all of them, for the order
      Object.defineProperties(o, Object.getOwnPropertyDescriptors(to));
    }
    if (!tell) continue;
    if (other) n.k++;
    n.u++;
    for (const k in { ...was, ...to }) {
      if (Object.is(at(was, k), at(to, k))) continue;
      wake(n, list ? to : at(to, k), list ? undefined : k);
      if (list) break;
    }
  }
};

/**
 * What is different in `b`, as JSON would show it, or undefined. `quick`: only whether anything is, and `a` is seen as
 * it was before that step. What both share is skipped, so this takes about as long as the change is large.
 */
export const diff = (a: any, b: any, quick?: Step): DiffResult | undefined => {
  a = bare(a);
  b = bare(b); // in a list that filter() made, there are proxies
  if (a === b) return;
  a = quick?.get(a)?.[1] || a;
  const list = Array.isArray(a);
  if (![a, b].every((v) => isObj(v) && isPlain(v)) || list !== Array.isArray(b)) {
    const was = text(a), now = text(b);
    // undefined: JSON leaves it out
    return was === now ? undefined : was === undefined ? { __added: b } : now === undefined ? { __removed: a } : { __old: a, __new: b };
  }
  if (quick && list && a.length !== b.length) return {};
  let out: DiffResult | undefined;
  for (const k of (list ? (a.length > b.length ? a : b).keys() : new Set([...Object.keys(a), ...Object.keys(b)])) as Iterable<any>) {
    const d = diff((a as any)[k], (b as any)[k], quick);
    if (!d) continue;
    (out ||= {})[k] = d;
    if (quick) break;
  }
  // The same keys in another order: no difference to show, but a step
  return out || (quick && !list && order(a, b) !== order(b, a) ? {} : undefined);
};
const order = (a: any, b: any) => text(Object.keys(a).filter((k) => Object.hasOwn(b, k)));

/** Is the object of `n` in the store, or was it before `step`? First look where it was read first. */
const under = (n: any, step?: Step): boolean => {
  if (n.s.x === n) return true;
  const { up, o } = n, from = up && (step?.get(up.o)?.[1] || up.o), is = (v: any) => bare(v) === o;
  return up && (is(from[n.at]) || Object.values(from).some(is)) && under(up, step);
};
const find = (v: any, o: any, step?: Step, seen = new Set()): boolean => {
  v = bare(v);
  return v === o || (isObj(v) && !seen.has(v) && !!seen.add(v) && Object.values(step?.get(v)?.[1] || v).some((x) => find(x, o, step, seen)));
};

/** Would anyone see that `step` happened? Not when it put in the same content, or wrote to an object that is gone. One that came or went is seen in the object that has it. */
export const shows = (step: Step, root: any): boolean =>
  [...step].some(([o, [n, was]]) => diff(was, o, step) && [step, undefined].every((step) => under(n, step) || find(root, o, step)));
