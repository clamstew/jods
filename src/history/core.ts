import { close, G, NODE, open as begin, wake } from "../core/store/engine";
import { bump, pulse } from "./pulse";
import type { HistoryOptions } from "./types";

/** What one turn of the code changed: each object that was written, with its node and a copy from before. */
type Step = Map<any, [node: any, was: any]>;

const copy = (o: any): any => (Array.isArray(o) ? o.slice() : Object.defineProperties({}, Object.getOwnPropertyDescriptors(o)));
/** What cannot be a text, such as a BigInt, is never the same as anything. */
const text = (v: any): any => {
  try {
    return JSON.stringify(v);
  } catch {
    return NaN;
  }
};
/** The keys that are different now. A list that came again from the server with the same content is no difference. */
const differ = (was: any, o: any): string[] =>
  was.length !== o.length ? ["length"] : Object.keys({ ...was, ...o }).filter((k) => was[k] !== o[k] && text(was[k]) !== text(o[k]));

// The last `input` event, seen before any handler. While it runs it has an `eventPhase`, and only typing in a text has an `inputType`.
let input: any;
const onInput = (event: any) => (input = event);

/** What `history()` returns. */
export class History<T = any> {
  declare readonly canUndo: boolean;
  declare readonly canRedo: boolean;
  /** The number of steps that can be undone. */
  declare readonly currentIndex: number;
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
  constructor(store: any, { maxEntries = 50, throttleMs = 0, active = true }: HistoryOptions = {}) {
    const { s } = store[NODE];
    let steps: Step[] = [], at = 0, now: Step = new Map(), typed: any, kind: any, time = 0, going = 0;
    const open = () => [...now].some(([o, [, was]]) => differ(was, o)[0]);
    const cell: any = pulse([() => !!at || open(), () => !!steps[at] && !open(), () => at + +open()]);
    const note = (n: any) => {
      if (going) return; // what a subscriber writes in answer to undo() is no step
      if (!now.size) {
        kind = input?.eventPhase && input.inputType;
        queueMicrotask(end);
      }
      if (!now.has(n.o)) now.set(n.o, [n, copy(n.o)]);
    };
    const join = (step?: Step) => step && now.forEach((had, o) => step.has(o) || step.set(o, [...had]));
    const end = () => {
      if (!now.size) return;
      if (open()) {
        const last: any = steps[at - 1], t = Date.now();
        if (typed && t - time < throttleMs) join(last);
        // Someone goes on typing: the same kind of key, in the same place
        else {
          if (!(kind && kind === typed && t - time < 1000 && [...now].every(([o, [, was]]) => last.has(o) && differ(was, o).every((k) => last.get(o)[1][k] !== was[k])))) {
            steps.length = at;
            steps.push(now);
            if (steps.length > maxEntries) steps.shift();
            at = steps.length;
          }
          typed = kind || 1;
          time = t;
        }
      }
      // Other objects with the same content, for example a list that came again from the server: the steps beside get to know them
      else [steps[at - 1], steps[at]].forEach(join);
      now = new Map();
      bump(cell);
    };
    const go = (by: number) => {
      this.flush();
      const was = text(s.x.o);
      let step;
      begin(store);
      // A step that nobody can see, such as a write to a row that was gone already, goes with the next one
      while ((step = steps[by < 0 ? at - 1 : at]) && text(s.x.o) === was) {
        at += by;
        for (const [o, had] of step) {
          const [n, to] = had;
          had[1] = copy(o);
          for (const k in o) delete o[k];
          if (Array.isArray(o)) o.length = 0;
          Object.defineProperties(o, Object.getOwnPropertyDescriptors(to));
          n.k++;
          n.ks = 0;
          wake(n, to);
        }
      }
      going = 1;
      try {
        close();
        bump(cell);
      } finally {
        going = 0;
      }
    };
    const view = (k: number) => ({ get: () => {
      const v = cell.v(k);
      G.cur?.l.push(cell, k, v);
      return v;
    } });
    Object.defineProperties(this, { canUndo: view(0), canRedo: view(1), currentIndex: view(2) });
    this.undo = () => go(-1);
    this.redo = () => go(1);
    this.travelTo = (index) => {
      this.flush();
      while (index < at && at) go(-1);
      while (index > at && steps[at]) go(1);
    };
    this.flush = () => {
      end();
      typed = 0;
    };
    this.clear = () => {
      this.flush();
      steps = [];
      at = 0;
      bump(cell);
    };
    this.destroy = () => {
      s.h.delete(note);
    };
    if (active) {
      globalThis.addEventListener?.("input", onInput, true);
      (s.h ||= new Set()).add(note);
    }
  }
}
