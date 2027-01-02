import { bare, due, flush as tell, G, isPlain, NODE, note as before, raw, top, valueAt } from "../core/store/engine";
import { COMPUTED_SYMBOL } from "../core/computed-value";
import { pulse } from "./pulse";
import type { HistoryOptions } from "./types";

/** From this store outwards: the first one that `is` says yes to. A store can be in several others, and in a circle. */
const outwards = (s: any, is: (s: any) => any, seen = new Set()): any => {
  if (is(s)) return s;
  if (seen.has(s)) return;
  seen.add(s);
  for (const ref of s.in || []) {
    const up = ref.deref(), found = up ? outwards(up, is, seen) : s.in.delete(ref);
    if (up && found) return found;
  }
};

/** What one turn of the code changed. For a store that is shared, jods/live has its own: it takes back only what was done here. */
export interface Step {
  /** Did it change something? */
  open(): any;
  /** Something that is in the store? */
  shows(): any;
  /** The places that it changed, and what is there now. */
  at(): [o: any, k: any, v: any][];
  /** Puts what the next turn did into this step. */
  join(next: any): void;
  /** Takes it back, or makes it again. Then this is the step for the other way. */
  back(undo: boolean): void;
}

/** Puts these keys of `from` into `to`. It runs no getter. One by one is four times as fast as with all descriptors at once. */
const put = (to: any, from: any, keys: string[]): any => {
  for (const k of keys) {
    const d = Object.getOwnPropertyDescriptor(from, k)!;
    if (d.writable && k !== "__proto__") to[k] = d.value;
    else Object.defineProperty(to, k, d);
  }
  return to;
};
const copy = (o: any, keys = Object.keys(o)): any => (Array.isArray(o) ? o.slice() : put({}, o, keys));
const list = (v: any) => typeof v === "object" && v && !v[NODE] && isPlain(v);
/** A Date as the text that is saved of it. */
const day = (v: any) => (v instanceof Date ? v.toJSON() || v + "" : v);
/** A method is no data: undo leaves the newest one where it is, and to write one is no step. Nor is it to add a computed value. */
const stays = (was: any, now: any) => typeof now === "function" && (was === undefined || (typeof was === "function" && !was[COMPUTED_SYMBOL]));

/** Each object that was written, with its node, a copy from before, and the keys that it had then. */
class Turn extends Map<any, [node: any, was: any, had: string[]]> implements Step {
  /** The keys that were written, as long as this turn goes on. 0: it can be any of them. So not all of 10,000 keys are compared for one. */
  declare wrote: Map<any, Set<string> | 0> | undefined;
  declare root: any; // root: the store object this turn belongs to
  constructor(root: any) {
    super();
    this.root = root;
    this.wrote = new Map();
  }
  note(n: any, key?: string) {
    const { o } = n, keys = this.wrote!.get(o);
    if (!this.has(o)) {
      const had = Object.keys(o);
      this.set(o, [n, copy(o, had), had]);
    }
    if (key === undefined || key === "length") this.wrote!.set(o, 0); // length: what is behind it is gone too
    else if (keys) keys.add(key);
    else if (keys !== 0) this.wrote!.set(o, new Set([key]));
  }
  /** The keys that are different in `b`, or only the first one. It runs no getter. before: `a` is as it was before this turn. */
  differ(a: any, b: any, one?: number, before?: boolean, deep = 0): string[] {
    const out: string[] = [];
    // Two lists of another length are different, whatever is in them. In an object, `length` is a key like any other
    const keys = this.wrote?.get(b);
    for (const k of Array.isArray(a) && a.length !== b.length ? ["length"] : keys && this.get(b)![1] === a ? keys : Object.keys(a).concat(Object.keys(b).filter((k) => !Object.hasOwn(a, k)))) {
      const x = raw(valueAt(a, k)), y = raw(valueAt(b, k));
      if ((k in a || k in b) && !(k in a && k in b && this.same(x, y, before, deep)) && (!stays(x, y) || (!(k in a) && before && this.get(b)?.[2].includes(k))) && out.push(k) && one) break;
    }
    return out;
  }
  /** The same content, as in a list that came again from the server? A Date is the same as its saved text. A Map, a store or an instance is only the same as itself. */
  same(a: any, b: any, before: boolean | undefined, deep: number): boolean {
    return Object.is(day(a), day(b)) ||
      (list(a) && list(b) && Array.isArray(a) === Array.isArray(b) && deep < 99 && !this.differ((before && this.get(a)?.[1]) || a, b, 1, before, deep + 1).length);
  }
  open() {
    for (const [o, [, was]] of this) if (this.differ(was, o, 1).length) return 1;
  }
  at() {
    return [...this].flatMap(([o, [, was]]) => this.differ(was, o).map((k): [any, any, any] => [o, k, valueAt(o, k)]));
  }
  /** old: what was in the place of `v` before this turn, if `v` came in this turn. The two are compared then, not `v` with how it came. */
  shows(v = this.root, old = v, seen = new Map<any, any[]>()): any {
    if (!v || typeof v !== "object") return;
    const o = bare(v), from = bare(old), olds = seen.get(o); // seen: what it was compared with. It can be at two places
    if (!list(o) || olds?.includes(from)) return;
    if (olds) olds.push(from);
    else seen.set(o, [from]);
    const was = this.get(from)?.[1] || from;
    if (was !== o && this.differ(was, o, 1, true).length) return 1;
    return Object.keys(o).some((k) => this.shows(valueAt(o, k), valueAt(was, k), seen));
  }
  /** Another store that is not in this one, before or after this turn, is not ours. It may have been in it long ago. */
  only(s: any) {
    const inside = (before?: number) => {
      const seen = new Set(), look = (v: any): any => {
        const o = bare(v), x = (before && this.get(o)?.[1]) || o;
        if (list(o) && !seen.has(o) && seen.add(o)) for (const k in x) look(valueAt(x, k));
      };
      look(this.root);
      return seen;
    };
    let all: Set<any>[] | undefined;
    for (const [o, [n]] of this) if (n.s !== s && !(all ||= [inside(1), inside()]).some((x) => x.has(n.s.x.o))) this.delete(o);
  }
  join(next: any) {
    if (next instanceof Turn) for (const [o, had] of next) if (!this.has(o)) this.set(o, [...had]);
  }
  back(undo: boolean) {
    for (const [o, had] of this) {
      const [n, was] = had;
      before(n); // for another history, this is a write like any other
      had[1] = copy(o);
      if (Array.isArray(o)) {
        o.length = 0; // an empty place stays empty
        o.length = was.length;
        Object.assign(o, was);
        n.wake();
        continue;
      }
      const now = Object.keys(o);
      for (const k of now) {
        const v = valueAt(o, k);
        if (stays(valueAt(was, k), v) && (undo || k in was || !had[2].includes(k))) was[k] = v;
      }
      const keys = Object.keys(was), at = now.findIndex((k, i) => k !== keys[i]), same = at < 0 ? now.length : at; // same: so many keys stand where they stood before
      for (const k of now.slice(same)) delete o[k]; // for the same order as before
      put(o, was, keys.slice(same));
      for (const k of keys.slice(0, same)) {
        const a = Object.getOwnPropertyDescriptor(was, k)!, b = Object.getOwnPropertyDescriptor(o, k)!;
        if (Object.is(a.value, b.value) && a.get === b.get && a.set === b.set) continue;
        Object.defineProperty(o, k, a);
        n.wake(k);
      }
      if (same < now.length || same < keys.length) n.wake();
    }
  }
}

// The last `input` event, seen before any handler. While it runs it has an `eventPhase`, and only typing in a text has an `inputType`.
let input: any, size = 0, cut = false, line = false, visit = 0; // size: how long the text was before. cut: it pasted, or took more than one letter away. line: it is a field of one line. visit: counts how often somebody left a field
const onInput = (event: any) => {
  const field = event.composedPath()[0], length = (field.value ?? field.textContent ?? "").length;
  if (event.type === "focusout") visit++;
  else if (event.type === "beforeinput") size = length;
  else {
    input = event;
    line = field.localName === "input";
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
  /**
   * Takes back what one turn of your code wrote, or what was typed into one field until it was left.
   * In a store that is shared with jods/live, what others did stays.
   */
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
    // steps, at: the turns, and how many of them are done. now: the open turn. time: when the last step was written. places: what it changed, if someone typed.
    // kind, typed: how this turn and the last step are typed. 1: letters go, 2: letters come, 0: not typed. going: undo() or redo() writes, or somebody in answer to it
    let steps: Step[] = [], at = 0, now: any, time = 0, places: any[] = [], stay = -1, kind = 0, typed = 0, going = 0;
    const open = () => +!!(now && !G.out && now.open());
    /** Who reads `canUndo` and so on has to look again. */
    const news = () => (G.gen++, due(cell));
    const note = (n: any, key?: string) => {
      if (going && !G.out) return; // what a subscriber writes in answer to undo() is no step
      if (!outwards(n.s, (x) => x === s)) return; // it is only near this store, in a larger one
      if (!now) {
        now = outwards(s, (x) => x.turn)?.turn(s) || new Turn(s.x.o);
        kind = input?.eventPhase ? "di".indexOf(input.inputType?.[0]) + 1 : 0;
        news();
      }
      now.note?.(n, key);
    };
    /** Everybody has heard of this turn. */
    const end = () => {
      const turn = now;
      if (!turn) return;
      turn.only?.(s);
      // It came from outside. Saving puts it into the steps too, or undo would take it back
      if (G.out) {
        turn.open();
        const done = at;
        steps = steps.filter((step, i) => G.out!(step, turn, steps) !== false || (i < done && at--, false));
      }
      // Something was written. In a store that was inside of this one before, it is no step here
      else if (open() && turn.shows()) {
        const last = steps[at - 1], t = Date.now();
        if (time && t - time < throttleMs) last?.join(turn);
        else {
          const all = kind ? turn.at() : [], again = ([o, k]: any) => places.some((x) => x[0] === o && x[1] === k);
          // Someone goes on typing, in the same place
          // In a field of one line until it is left. In a longer text a pause ends the step, and so does a change of direction. Text that is replaced in one go can always be taken back
          if (last && !throttleMs && time && typed && kind && all.every(again) && !cut && (line ? stay === visit : typed <= kind && t - time < 1000)) last.join(turn);
          else {
            steps.length = at;
            steps.push(turn);
            if (steps.length > maxEntries) steps.shift();
            at = steps.length;
            // A comma that makes a tag of the text ends the text: the next letter is another step
            typed = kind > 1 && all.some((x: any) => x[2] === "" && again(x)) ? 0 : kind;
            places = all;
            stay = visit;
          }
          time = t;
        }
      }
      // Other objects with the same content, for example a list that came again from the server: the steps beside get to know them
      else {
        steps[at - 1]?.join(turn);
        steps[at]?.join(turn);
      }
      turn.wrote = undefined; // saving can change a step, and another turn can come to it
      now = 0;
      news();
    };
    const flush = () => {
      if (G.due) tell();
      end();
      time = 0; // who goes on typing begins a new step
    };
    const go = (to: (at: number) => number) => {
      flush();
      const goal = to(at), undo = goal < at;
      let step, seen: any = goal === at;
      going++;
      // A step that nobody can see, such as a write to a row that was gone already, goes with the next one
      while ((step = steps[undo ? at - 1 : at]) && (!seen || (undo ? at > goal : at < goal))) {
        at += undo ? -1 : 1;
        step.back(undo);
        seen ||= step.shows();
      }
      news();
      tell();
      going--;
    };

    /** What `render()` and subscribers follow. */
    const cell: any = pulse(
      () => !!(at || open()),
      () => !!steps[at] && !open(),
      () => Math.min(at + open(), maxEntries),
      () => (open() ? Math.min(at + 1, maxEntries) : steps.length)
    );
    ["canUndo", "canRedo", "currentIndex", "length"].forEach((k, i) => Object.defineProperty(this, k, { get: () => (cell.v(i), G.cur?.l.push(cell, i, G.gen), cell.is(i)) }));
    const own: any = {
      undo: () => go((at) => at - 1),
      redo: () => go((at) => at + 1),
      travelTo: (index: number) => go(() => index),
      flush,
      clear() {
        flush();
        steps = [];
        at = 0;
        news();
      },
      destroy() {
        const g = top(s);
        g.i?.delete(note);
        g.h?.delete(end);
      },
    };
    // Not in Object.keys(), and an app can replace them
    for (const k in own) Object.defineProperty(this, k, { value: own[k], writable: true, configurable: true });
    if (active) {
      const g = top(s);
      globalThis.addEventListener?.("beforeinput", onInput, true);
      globalThis.addEventListener?.("input", onInput, true);
      globalThis.addEventListener?.("focusout", onInput, true);
      (g.i ||= new Set()).add(note);
      (g.h ||= new Set()).add(end);
    }
  }
}
