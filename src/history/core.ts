import { api, bare, close, G, isPlain, news, NODE, note as before, open as begin, raw, tell, valueAt, wake } from "../core/store/engine";
import { COMPUTED_SYMBOL } from "../core/computed-value";
import type { HistoryOptions } from "./types";

/** What one turn of the code changed: each object that was written, with its node and a copy from before. */
type Step = Map<any, [node: any, was: any, gone?: string[]]>; // gone: function keys this step had before

const copy = (o: any): any => (Array.isArray(o) ? [...o] : Object.defineProperties({}, Object.getOwnPropertyDescriptors(o)));
const list = (v: any) => typeof v === "object" && v && !v[NODE] && isPlain(v);
/** A Date as the text that is saved of it. */
const day = (v: any) => (v instanceof Date ? v.toJSON() || v + "" : v);
/** A method is no data: undo leaves the newest one where it is, and to write one is no step. Nor is it to add a computed value. */
const stays = (was: any, now: any) => typeof now === "function" && (was === undefined || (typeof was === "function" && !was[COMPUTED_SYMBOL]));
/** hold: the current function stays, unless this step deleted that key. gone: function keys the step had before. */
const hold = (was: any, now: any, k: string, o: any, gone?: string[]) =>
  stays(was, now) && (!gone?.includes(k) || k in o);
/** The keys that are different in `b`, or only the first one. It runs no getter. step: `a` is as it was before that. */
const differ = (a: any, b: any, one?: number, step?: Step, deep = 0): string[] => {
  const out: string[] = [];
  // Two lists of another length are different, whatever is in them. In an object, `length` is a key like any other
  for (const k of new Set(Array.isArray(a) && a.length !== b.length ? ["length"] : [...Object.keys(a), ...Object.keys(b)])) {
    const x = raw(valueAt(a, k)), y = raw(valueAt(b, k));
    if (!(k in a && k in b && same(x, y, step, deep)) && !hold(x, y, k, a, step?.get(b)?.[2]) && out.push(k) && one) break;
  }
  return out;
};
/** The same content, as in a list that came again from the server? A Date is the same as its saved text. A Map, a store or an instance is only the same as itself. */
const same = (a: any, b: any, step: Step | undefined, deep: number): boolean =>
  Object.is(day(a), day(b)) ||
  (list(a) && list(b) && Array.isArray(a) === Array.isArray(b) && deep < 99 && !differ(step?.get(a)?.[1] || a, b, 1, step, deep + 1).length);
/** Is something in `v` that `step` changes? */
const shows = (v: any, step: Step, seen = new Set()): any => {
  const o = bare(v), had = step.get(o);
  if (had && differ(had[1], o, 1, step).length) return 1;
  return list(o) && !seen.has(o) && seen.add(o) && (Array.isArray(o) ? o : Object.keys(o).map((k) => valueAt(o, k))).some((x) => shows(x, step, seen));
};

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
  /** Takes back what one turn of your code wrote, or what was typed into one field without a pause of a second. */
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
    // steps, at: the turns, and how many of them are done. now: the open turn. time: when the last step was written.
    let steps: Step[] = [], at = 0, now: Step = new Map(), time = 0;
    // kind, typed: how this turn and the last step are typed. 1: letters go, 2: letters come, 0: not typed. going: subscribers hear of undo() or redo()
    let kind = 0, typed = 0, going = 0;
    const open = () => {
      for (const [o, [, was]] of now) if (differ(was, o, 1).length) return 1;
      return 0;
    };
    const live: any = {
      canUndo: () => !!(at || open()),
      canRedo: () => !!steps[at] && !open(),
      currentIndex: () => (at + open() < maxEntries ? at + open() : maxEntries),
      length: () => (open() ? live.currentIndex() : steps.length),
    };
    /** What `render()` and subscribers follow. They look at `live` again when something was written, and when a step ends. */
    const cell: any = { w: new Set(), n: 0, t: 0, v: (k: string) => live[k]() };
    /** Computed values that read it have to look again. */
    const old = () => {
      cell.t = ++G.gen;
      tell(cell, [], new Set());
    };
    const say = () => {
      cell.t = ++G.gen;
      news([cell]);
    };
    const note = (n: any) => {
      if (going) return; // what a subscriber writes in answer to undo() is no step
      old();
      if (!now.size) {
        kind = input?.eventPhase ? "di".indexOf(input.inputType?.[0]) + 1 : 0;
        queueMicrotask(end);
      }
      if (!now.has(n.o)) now.set(n.o, [n, copy(n.o)]);
    };
    const join = (step?: Step) => {
      if (!step) return;
      for (const [o, had] of now) if (!step.has(o)) step.set(o, [...had]);
    };
    const end = () => {
      if (!now.size) return;
      // Something was written. In a store that was inside of this one before, it is no step here
      if (open() && ([...now.values()].some(([n]) => n.s === s) || shows(s.x.o, now))) {
        const last = steps[at - 1], t = Date.now();
        if (time && t - time < throttleMs) join(last);
        else {
          // While someone types: what changed, and whether it changed in the last step too
          const all: any[] = [];
          if (kind) for (const [o, [, was]] of now) for (const k of differ(was, o)) all.push([valueAt(o, k), last?.has(o) && valueAt(last.get(o)![1], k) !== valueAt(was, k)]);
          // Someone goes on typing, in the same place
          if (!(!throttleMs && typed && typed <= kind && !cut && t - time < 1000 && all.every(([, again]) => again))) {
            steps.length = at;
            steps.push(now);
            if (steps.length > maxEntries) steps.shift();
            at = steps.length;
            // A comma that makes a tag of the text ends the text: the next letter is another step
            typed = kind > 1 && all.some(([v, again]) => again && v === "") ? 0 : kind;
          }
          time = t;
        }
      }
      // Other objects with the same content, for example a list that came again from the server: the steps beside get to know them
      else {
        join(steps[at - 1]);
        join(steps[at]);
      }
      now = new Map();
      say();
    };
    const flush = () => {
      end();
      time = 0; // who goes on typing begins a new step
    };
    const go = (by: number, to?: number) => {
      flush();
      const goal = to ?? at + by, back = goal < at;
      let step, seen: any = !(goal - at);
      going++;
      begin(store);
      // A step that nobody can see, such as a write to a row that was gone already, goes with the next one
      while ((step = steps[back ? at - 1 : at]) && (!seen || (back ? at > goal : at < goal))) {
        seen ||= shows(s.x.o, step);
        at += back ? -1 : 1;
        for (const [o, had] of step) {
          const [n, was] = had;
          before(n); // for another history, this is a write like any other
          if (back) { // gone: function keys on the snapshot we leave; redo drops a current one that was there and is not on `was`
            had[2] = Object.keys(was).filter((k) => typeof valueAt(was, k) === "function");
          }
          had[1] = copy(o);
          if (Array.isArray(o)) o.length = 0;
          for (const k in o) {
            const now = valueAt(o, k);
            if (hold(valueAt(was, k), now, k, was, had[2]) || (back && stays(valueAt(was, k), now))) was[k] = now;
            delete o[k]; // all of them, for the same order as before
          }
          Object.defineProperties(o, Object.getOwnPropertyDescriptors(was));
          n.k++;
          n.ks = 0;
          wake(n, was, undefined, s);
        }
      }
      old();
      try {
        try {
          close();
        } finally {
          say();
        }
      } finally {
        going--;
      }
    };
    const stop = active && api.subscribe(s, say, { skipInitialCall: true });
    const own: any = {
      undo: () => go(-1),
      redo: () => go(1),
      travelTo: (index: number) => go(0, index),
      flush,
      clear() {
        flush();
        steps = [];
        at = 0;
        say();
      },
      destroy() {
        s.h?.delete(note);
        if (stop) stop();
        say();
      },
    };
    // Not in Object.keys(), and an app can replace them
    for (const k in own) Object.defineProperty(this, k, { value: own[k], writable: true, configurable: true });
    for (const k in live) Object.defineProperty(this, k, { get() { const v = live[k](); G.cur?.l.push(cell, k, v); return v; } });
    if (active) {
      globalThis.addEventListener?.("beforeinput", onInput, true);
      globalThis.addEventListener?.("input", onInput, true);
      (s.h ||= new Set()).add(note);
    }
  }
}
