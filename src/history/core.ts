import { bare, due, flush as tell, G, isPlain, NODE, note as before, raw, top, valueAt, wake } from "../core/store/engine";
import { COMPUTED_SYMBOL } from "../core/computed-value";
import { pulse } from "./pulse";
import type { HistoryOptions } from "./types";

/**
 * What was done to one object: [its node, before, after, keys that stood behind a deleted one]. Of a list these are copies,
 * of an object the written keys with their descriptors. Undo writes only where it finds what is in "after": the rest was
 * done by somebody else.
 */
type Change = [node: any, was: any, is: any, behind: any];
type Step = Change[];

const at = Object.getOwnPropertyDescriptor;
const plain = (v: any) => typeof v === "object" && v && !v[NODE] && isPlain(v);
const alike = (a: any, b: any) => plain(a) && plain(b) && Array.isArray(a) === Array.isArray(b);
/** A Date as the text that is saved of it. */
const day = (v: any) => (v instanceof Date ? v.toJSON() || v + "" : v);
/** The same content, as in a list that came again from the server? A Map, a store or an instance is only the same as itself. */
const same = (a: any, b: any, deep = 0): boolean => {
  a = raw(a);
  b = raw(b);
  if (Object.is(day(a), day(b))) return true;
  if (!alike(a, b) || deep > 99) return false;
  const keys = Object.keys(a);
  return a.length === b.length && keys.length === Object.keys(b).length && keys.every((k) => k in b && same(valueAt(a, k), valueAt(b, k), deep + 1));
};
/** The same for two descriptors */
const equal = (a?: PropertyDescriptor, b?: PropertyDescriptor): boolean => a === b || !!(a && b && a.get === b.get && same(a.value, b.value));
/** To write a method is no change of the data, and neither is to add a computed value */
const free = (a?: PropertyDescriptor, b?: PropertyDescriptor) => typeof b?.value === "function" && (!a || (typeof a.value === "function" && !a.value[COMPUTED_SYMBOL]));
const dict = (): any => Object.create(null);
/** The keys that are different, each with its new value. Two lists of another length are different, whatever is in them. now: the object itself, for an open turn */
const places = (was: any, is: any, now?: any): [key: string, value: any][] =>
  Array.isArray(was)
    ? was.length !== is.length ? [["length", is.length]] : was.flatMap((x, i) => (same(x, is[i]) ? [] : [["" + i, is[i]] as [string, any]]))
    : Object.keys(was).flatMap((k) => {
        const b = now ? at(now, k) : is[k];
        return equal(was[k], b) || (now && free(was[k], b)) ? [] : [[k, b?.value]];
      });
/** What a row is known by */
const name = (x: any) => (plain((x = bare(x))) ? x.id ?? x : x);
const names = (l: any[]) => new Map(l.map((x, i) => [name(x), i]));

// The last `input` event, seen before any handler. While it runs it has an `eventPhase`, and only typing in a text has an `inputType`.
let input: any, size = 0, cut = false; // size: how long the text was before. cut: it pasted, or took more than one letter away
const onInput = (event: any) => {
  const field = event.composedPath()[0], length = (field.value ?? field.textContent ?? "").length;
  if (event.type === "beforeinput") size = length;
  else {
    input = event;
    // An IME replaces what it shows all the time: that is still the same word
    cut = !event.isComposing && (event.inputType?.includes("From") || size + (event.data?.length || 0) - length > 1);
    size = 0;
  }
};

/** What `history()` returns. */
export class History<T = any> {
  declare readonly canUndo: boolean;
  declare readonly canRedo: boolean;
  /** The number of steps that can be undone. */
  declare readonly currentIndex: number;
  /** The number of all steps, also of those that can be redone: `travelTo(length)` goes to the last one. */
  declare readonly length: number;
  /** Takes back what one turn of your code wrote, or what was typed into one field without a pause of a second. What others did since stays. */
  declare undo: () => void;
  declare redo: () => void;
  /** Goes to a step: 0 is the start. */
  declare travelTo: (index: number) => void;
  /** Ends the step now: who goes on typing begins a new one. */
  declare flush: () => void;
  /** Forgets all steps. */
  declare clear: () => void;
  /** Records nothing more. */
  declare destroy: () => void;
  constructor(store: T, { maxEntries = 50, throttleMs = 0, active = true }: HistoryOptions = {}) {
    const { s } = (store as any)[NODE];
    // done, undone: the steps on both sides. now: what the open turn wrote. fresh: objects that are new in it. time: when the last step was written.
    // kind, typed: how this turn and the last step are typed. 1: letters go, 2: letters come, 0: not typed. going: undo() or redo() writes, or somebody in answer to it
    let done: Step[] = [], undone: Step[] = [], now = new Map<any, Change>(), fresh = new Set(), time = 0, kind = 0, typed = 0, going = 0;
    /** An object that was replaced by a new one for the same thing: a row that came again from the server, or `{ ...row, done: true }` */
    const next = new WeakMap<object, any>();

    /** Before each write */
    const note = (n: any, k: any, v: any, gone: any): void => {
      const { o } = n, all = Array.isArray(o);
      if (!now.size) {
        kind = input?.eventPhase ? "di".indexOf(input.inputType?.[0]) + 1 : 0;
        due(cell);
      }
      let c = now.get(o);
      if (!c) now.set(o, (c = [n, all ? o.slice() : dict(), 0, dict()]));
      if (!all) {
        const keys = gone && Object.keys(o);
        if (!(k in c[1])) c[1][k] = at(o, k);
        if (gone) c[3][k] = keys.slice(keys.indexOf(k) + 1);
      }
      look(v);
    };
    /** Notes all objects in `v` that were not in the store before */
    const look = (v: any): void => {
      if (!plain(v) || s.has(v) || fresh.has(v)) return;
      fresh.add(v);
      for (const k in v) look(valueAt(v, k));
    };
    /** `b` takes the place of `a`. Gives a copy of it as it is now: what others write into it later is not in there */
    const pair = (a: any, b: any): any => {
      a = raw(a);
      b = raw(b);
      if (a === b || !alike(a, b) || a.id !== b.id || !(fresh.has(b) || next.get(a) === b || next.get(b) === a)) return b;
      next.delete(b);
      next.set(a, b);
      if (Array.isArray(b)) return pairs(a, b);
      const c: any = {};
      for (const k in b) c[k] = pair(valueAt(a, k), valueAt(b, k));
      return c;
    };
    /** The same for the rows of a list. A row is known by its id */
    const pairs = (a: any[], b: any[]): any[] => {
      let from = 0, end = 0;
      while (from < b.length && a[from] === b[from]) from++;
      while (end < b.length - from && end < a.length - from && a.at(-1 - end) === b.at(-1 - end)) end++;
      const old = names(a.slice(from, a.length - end)), out = b.slice();
      for (let i = from; i < b.length - end; i++) if (b[i]?.id != null && old.has(b[i].id)) out[i] = pair(a[from + old.get(b[i].id)!], b[i]);
      return out;
    };
    /** What was written since the last time, without what changes nothing */
    const turn = (): Step => {
      const out: Step = [];
      for (const [o, [n, was, , behind]] of now) {
        let is: any;
        if (Array.isArray(o)) {
          is = pairs(was, o);
          if (was.length === o.length && was.every((x: any, i: number) => Object.is(x, o[i]))) continue;
        } else for (const k in was) {
          const a = was[k], b = at(o, k), v = a && b && pair(a.value, b.value);
          if (!going && free(a, b) || (a && b ? Object.is(raw(a.value), raw(b.value)) && a.get === b.get : a === b)) delete was[k];
          else (is ||= dict())[k] = v ? { ...b, value: v } : b;
        }
        if (is) out.push([n, was, is, behind]);
      }
      now = new Map();
      fresh = new Set();
      return out;
    };
    /** Did the open turn change something? */
    const open = (): number => {
      if (!G.out && !going) for (const [o, [, was]] of now) if (places(was, Array.isArray(o) ? o : was, o)[0]) return 1;
      return 0;
    };
    /** Is one of these objects in the store? */
    const shows = (step: Step): any => {
      const all = new Set(step.map(([n]) => n.o)), seen = new Set(), look = (v: any): any => {
        const o = bare(v);
        return all.has(o) || (plain(o) && !seen.has(o) && seen.add(o) && (Array.isArray(o) ? o : Object.keys(o).map((k) => valueAt(o, k))).some(look));
      };
      return look(s.x.o);
    };
    /** Puts what a turn did into the step before it: one change for each place, unless somebody else changed it in between */
    const join = (last: Step, turn: Step): void => {
      for (const c of turn) {
        const [n, was, is, behind] = c, old = last.find(([m]) => m === n);
        if (!old || Array.isArray(was)) old && same(old[2], was) ? (old[2] = is) : last.push(c);
        else for (const k in was) {
          if (!(k in old[1])) (old[1][k] = was[k]), (old[3][k] = behind[k]);
          else if (!equal(old[2][k], was[k])) {
            last.push([n, { ...dict(), [k]: was[k] }, { ...dict(), [k]: is[k] }, behind]);
            continue;
          }
          old[2][k] = is[k];
        }
      }
    };
    /** The turn is over, everybody has heard of it */
    const end = (): void => {
      if (!now.size) return;
      const step = turn(), last = done.at(-1)!, t = Date.now();
      // In a store that was inside of this one before, it is no step here
      if (step.some(([, was, is]) => places(was, is)[0]) && !G.out && !going && (step.some(([n]) => n.s === s) || shows(step))) {
        // While someone types: the new values, and did the last step change the same places?
        const all = kind ? step.flatMap(([n, was, is]) => places(was, is).map(([k, v]) => [v, last?.some(([m, a, b]) => m === n && places(a, b).some(([j]) => j === k))])) : [];
        if (time && t - time < throttleMs) join(last, step);
        // Someone goes on typing, in the same place
        else if (!throttleMs && typed && typed <= kind && !cut && t - time < 1000 && all.every(([, again]) => again)) {
          join(last, step);
          time = t;
        } else {
          undone = [];
          done.push(step);
          if (done.length > maxEntries) done.shift();
          // A comma that makes a tag of the text ends the text: the next letter is another step
          typed = kind > 1 && all.some(([v, again]) => again && v === "") ? 0 : kind;
          time = t;
        }
        if (!done.at(-1)!.some(([, was, is]) => places(was, is)[0])) done.pop();
      }
      due(cell);
    };
    const flush = () => {
      if (G.due) tell();
      end();
      time = 0; // who goes on typing begins a new step
    };

    /** Writes `to` at `k`, or removes it */
    const put = (n: any, k: any, to: PropertyDescriptor | undefined, behind: string[] = []): void => {
      const { o } = n, had = at(o, k);
      before(n, k, to?.value, !to); // for another history, this is a write like any other
      if (had && to) pair(had.value, to.value);
      if (to) Object.defineProperty(o, k, to);
      else delete o[k];
      // It stands where it stood
      if (!had) for (const b of behind) {
        const d = at(o, b);
        if (d) delete o[b], Object.defineProperty(o, b, d);
      }
      wake(n, k, !had || !to);
    };
    /** Takes back what is different between `was` and `is` in this object, where it is still so */
    const back = (n: any, was: any, is: any, behind?: any): void => {
      const { o } = n;
      if (Array.isArray(o)) return list(n, was, is);
      for (const k in was) {
        const a = was[k], b = is[k], c = at(o, k);
        if (equal(c, b)) put(n, k, a, behind?.[k]);
        else if (a && b && c) inner(n, c.value, a.value, b.value);
      }
    };
    /** The same inside of `v`, which I had replaced as a whole. Now somebody else has changed something in it */
    const inner = (n: any, v: any, was: any, is: any): void => {
      v = raw(v);
      if (!alike(was, is) || !alike(v, is) || was.id !== is.id) return; // it is something else now
      const all = (o: any, too: any) => {
        const out = Object.assign(dict(), Object.getOwnPropertyDescriptors(o));
        for (const k in too) out[k] ||= undefined;
        return out;
      };
      n = nodeOf(n, v);
      if (Array.isArray(v)) list(n, was, is);
      else back(n, all(was, is), all(is, was));
    };
    const nodeOf = (n: any, o: any) => n.s.wrap(o)[NODE];
    const list = (n: any, was: any[], is: any[]): void => {
      const { o } = n;
      let to = was;
      if (!same(o, is)) {
        // Somebody else has changed the list too: only my rows
        const a = names(was), b = names(is), c = names(o);
        if (a.size < was.length || b.size < is.length || c.size < o.length) return; // the same twice in it: nobody can say which one is which
        // away: rows that I moved. When two changed their order, it is the one that went further
        const away = new Set(), x = [...a.keys()].filter((k) => b.has(k)), y = [...b.keys()].filter((k) => a.has(k));
        for (let i = 0, j = 0; i < x.length; )
          if (x[i] === y[j]) i++, j++;
          else if (away.has(x[i])) i++;
          else if (away.has(y[j])) j++;
          else away.add(y.indexOf(x[i]) - j < x.indexOf(y[j]) - i ? y[j] : x[i]);
        // What I added goes, and what I moved is put to its place below
        to = o.filter((r: any) => a.has(name(r)) ? !away.has(name(r)) : !b.has(name(r))).map((r: any) => {
          const old = was[a.get(name(r))!], mine = is[b.get(name(r))!];
          if (!old || !mine || same(old, mine)) return r;
          if (same(r, mine)) return old;
          inner(n, r, old, mine);
          return r;
        });
        // What I removed or moved comes back, behind the row it stood behind
        was.forEach((r, i) => {
          const k = name(r);
          if (b.has(k) ? !away.has(k) || !c.has(k) : c.has(k)) return;
          const has = names(to);
          let p = i;
          while (p && !has.has(name(was[p - 1]))) p--;
          const then = p ? 0 : was.slice(i).findIndex((r) => has.has(name(r)));
          to.splice(p ? has.get(name(was[p - 1]))! + 1 : then < 0 ? 0 : has.get(name(was[i + then]))!, 0, b.has(k) ? o[c.get(k)!] : r);
        });
      }
      if (to.length === o.length && to.every((r, i) => r === o[i])) return;
      before(n, undefined, to);
      pairs(o.slice(), to);
      o.length = 0;
      for (const r of to) o.push(r);
      wake(n);
    };
    /** One step, from one side to the other: what it writes is the step for the way back */
    const go = (from: Step[], to: Step[]): void => {
      const out: Step = [];
      let seen;
      // A step that shows nothing, such as a write to a row that somebody else has removed, goes with the next one
      while (!seen && from[0]) {
        for (const [n, was, is, behind] of from.pop()!.reverse()) {
          let { o } = n;
          while (next.has(o)) o = next.get(o);
          back(o === n.o ? n : nodeOf(n, o), was, is, behind);
        }
        const step = turn();
        seen = shows(step);
        out.push(...step);
      }
      if (out[0]) to.push(out);
    };
    const hooks = (what: "add" | "delete") => {
      const g = top(s);
      (g.i ||= new Set())[what](note);
      (g.h ||= new Set())[what](end);
    };
    /** Everybody hears once, and what they write in answer is no step */
    const move = (fn: () => void) => () => {
      flush();
      hooks("add"); // after destroy() too: what this writes is needed for the way back
      going = 1;
      try {
        fn();
        due(cell);
        tell();
        end();
      } finally {
        going = 0;
        if (!active) hooks("delete");
      }
    };

    /** What `render()` and subscribers follow */
    const cell: any = pulse(
      () => !!(done[0] || open()),
      () => !!undone[0] && !open(),
      () => Math.min(done.length + open(), maxEntries),
      () => (open() ? cell.is(2) : done.length + undone.length)
    );
    ["canUndo", "canRedo", "currentIndex", "length"].forEach((k, i) => Object.defineProperty(this, k, { get: () => (cell.v(2), cell.v(i), G.cur?.l.push(cell, i, G.gen), cell.is(i)) }));
    const own: any = {
      undo: move(() => go(done, undone)),
      redo: move(() => go(undone, done)),
      travelTo: (index: number) => move(() => {
        while (done.length > index && done[0]) go(done, undone);
        while (done.length < index && undone[0]) go(undone, done);
      })(),
      flush,
      clear() {
        flush();
        done = [];
        undone = [];
        G.gen++;
        due(cell);
      },
      destroy() {
        active = false;
        hooks("delete");
      },
    };
    // Not in Object.keys(), and an app can replace them
    for (const k in own) Object.defineProperty(this, k, { value: own[k], writable: true, configurable: true });
    if (active) {
      globalThis.addEventListener?.("beforeinput", onInput, true);
      globalThis.addEventListener?.("input", onInput, true);
      hooks("add");
    }
  }
}
