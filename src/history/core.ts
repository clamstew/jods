import { close, G, isOpen, NODE, open as begin, wake } from "../core/store/engine";
import { COMPUTED_SYMBOL } from "../core/computed-value";
import { bump, miss, pulse } from "./pulse";
import type { HistoryOptions } from "./types";

/** What one turn of the code changed: each object that was written, with its node and a copy from before. */
type Step = Map<any, [node: any, was: any]>;

const clone = (v: any): any => (v instanceof Date ? new Date(v.getTime()) : v);
const copy = (o: any): any => {
  if (Array.isArray(o)) return o.map(clone);
  const out: any = {};
  for (const k of Reflect.ownKeys(o)) {
    const d = Object.getOwnPropertyDescriptor(o, k)!;
    if ("value" in d) d.value = clone(d.value);
    Object.defineProperty(out, k, d);
  }
  return out;
};
const ids = new WeakMap<object, number>(); // ids: Map, Set, Date, and computed identity, so a replacement is a change
let nid = 0; // nid: next identity number
const mark = (v: object) => ids.get(v) ?? (ids.set(v, ++nid), nid);
/** A text of `v` that sees BigInt, Map, Set, Date, computed, and keys whose value is undefined. */
const text = (v: any): string => {
  const seen = new WeakSet<object>();
  try {
    return (
      JSON.stringify(v, function (k, x) {
        const raw = (this as any)[k];
        if (typeof raw === "bigint") return "\0b" + raw;
        if (typeof raw === "number" && (!Number.isFinite(raw) || Object.is(raw, -0))) return "\0n" + (Object.is(raw, -0) ? "-0" : raw);
        if (typeof raw === "function") return raw[COMPUTED_SYMBOL] ? ["\0F", mark(raw)] : "\0f";
        if (raw === undefined && k !== "") return "\0u";
        if (raw && typeof raw === "object") {
          if (raw instanceof Date) return raw.toJSON?.() ?? ["\0D", raw.getTime()];
          if (raw instanceof RegExp) return ["\0R", raw.source, raw.flags];
          if (raw instanceof Map) return ["\0M", mark(raw), [...raw]];
          if (raw instanceof Set) return ["\0S", mark(raw), [...raw]];
          if (seen.has(raw)) return "\0c";
          seen.add(raw);
        }
        return x;
      }) ?? "\0u"
    );
  } catch {
    return "\0e";
  }
};
/** The keys that are different now. A list that came again from the server with the same content is no difference. */
const differ = (was: any, o: any): string[] =>
  was.length !== o.length
    ? ["length"]
    : Object.keys({ ...was, ...o }).filter(
        (k) =>
          Object.hasOwn(was, k) !== Object.hasOwn(o, k) ||
          (!Object.is(was[k], o[k]) && text(was[k]) !== text(o[k]))
      );

// The last `input` event, seen before any handler. While it runs it has an `eventPhase`, and only typing in a text has an `inputType`.
let input: any, oldText: string | null = null, cut = false; // cut: this key took more than one letter away
const onInput = (event: any) => {
  const field = event.composedPath?.()[0] ?? event.target;
  const now = "" + (field?.value ?? field?.textContent ?? "");
  if (event.type === "beforeinput") {
    oldText = now;
    return;
  }
  let start = 0, end = 0;
  const size = oldText == null || event.isComposing ? 0 : oldText.length;
  const both = Math.min(size, now.length);
  while (start < both && oldText![start] === now[start]) start++;
  while (end < both - start && oldText![size - 1 - end] === now[now.length - 1 - end]) end++;
  cut = size - start - end > 1;
  oldText = null;
  input = event;
};

/** What `history()` returns. */
export class History<T = any> {
  declare readonly canUndo: boolean;
  declare readonly canRedo: boolean;
  /** The number of steps that can be undone. */
  declare readonly currentIndex: number;
  /** Takes back what one turn of your code wrote, or what was typed into one field without a pause of a second. */
  undo() {
    run.get(this)!.go(-1);
  }
  redo() {
    run.get(this)!.go(1);
  }
  /** Goes to a step: 0 is the start. */
  travelTo(index: number) {
    const h = run.get(this)!;
    h.flush();
    h.travel(index);
  }
  /** Ends the step now: who goes on typing begins a new one. */
  flush() {
    const h = run.get(this)!;
    h.end();
    h.typed(0);
  }
  /** Forgets all steps. */
  clear() {
    const h = run.get(this)!;
    this.flush();
    h.reset();
  }
  /** Records nothing more. */
  destroy() {
    run.get(this)!.destroy();
  }
  constructor(store: T, { maxEntries = 50, throttleMs = 0, active = true }: HistoryOptions = {}) {
    const { s } = (store as any)[NODE];
    let steps: Step[] = [], at = 0, now: Step = new Map(), typed: any, kind: any, time = 0, going = 0;
    // steps: recorded turns. at: currentIndex. now: the open turn. typed: last input kind, or 1 after a plain write.
    // kind: inputType of this turn. time: when the last step ended. going: undo/redo is writing.
    const open = () => [...now].some(([o, [, was]]) => differ(was, o)[0]);
    const cell: any = pulse([() => !!at || open(), () => !!steps[at] && !open(), () => Math.min(maxEntries, at + +open())]);
    const inside = (v: any, gone: any, seen: Set<any>): any => {
      if (v?.[NODE]?.s === gone && v[NODE].s.x === v[NODE]) return 1;
      v = v?.[NODE] && v[NODE].s.x !== v[NODE] ? v[NODE].o : v;
      if (!v || typeof v !== "object" || seen.has(v)) return;
      seen.add(v);
      for (const k of Object.keys(v)) if (inside(v[k], gone, seen)) return 1;
    };
    const note = (n: any) => {
      if (going) return; // what a subscriber writes in answer to undo() is no step
      if (n.s !== s && !inside(s.x.o, n.s, new Set())) return n.s.up?.delete(s.r); // a store taken out is no step of this one
      if (!now.size) {
        kind = input?.eventPhase && input.inputType;
        queueMicrotask(end);
      }
      if (!now.has(n.o)) now.set(n.o, [n, copy(n.o)]);
    };
    const join = (step?: Step) => step && now.forEach((had, o) => step.has(o) || step.set(o, [...had]));
    const end = () => {
      if (!now.size) return;
      const seen = [cell.v(0), cell.v(1), cell.v(2)];
      if (open()) {
        const last: any = steps[at - 1], t = Date.now();
        if (throttleMs && typed && t - time < throttleMs) join(last);
        // Someone goes on typing: the same kind of key, in the same place
        else {
          if (!(!throttleMs && !cut && /^(ins|del)/.test(kind) && (kind.slice(0, 3) === String(typed).slice(0, 3) || (/^ins/.test(kind) && /^del/.test(typed))) && t - time < 1000 && [...now].every(([o, [, was]]) => last?.has(o) && differ(was, o).every((k) => last.get(o)[1][k] !== was[k])) && [...(last?.keys() || [])].every((o) => now.has(o)))) {
            steps.length = at;
            steps.push(now);
            if (steps.length > maxEntries) steps.shift();
            at = steps.length;
            typed = kind || 1;
          }
          time = t;
        }
      }
      // Other objects with the same content, for example a list that came again from the server: the steps beside get to know them
      else [steps[at - 1], steps[at]].forEach(join);
      now = new Map();
      if (seen[0] !== cell.v(0) || seen[1] !== cell.v(1) || seen[2] !== cell.v(2)) bump(cell);
    };
    const put = (step: Step) => {
      let moved = 0;
      for (const [o, had] of step) {
        const [n, to] = had, before = copy(o);
        had[1] = before;
        for (const k in o) if (typeof o[k] !== "function") delete o[k];
        if (Array.isArray(o)) o.length = 0;
        Object.defineProperties(o, Object.getOwnPropertyDescriptors(to));
        n.k++;
        n.ks = 0;
        wake(n, to);
        if (differ(before, o)[0]) moved = 1;
      }
      return moved;
    };
    const go = (by: number, quiet?: number) => {
      if (!quiet) this.flush();
      let step;
      if (!quiet) begin(store);
      going = 1;
      // A step that nobody can see, such as a write to a row that was gone already, goes with the next one
      while ((step = steps[by < 0 ? at - 1 : at])) {
        at += by;
        if (put(step)) break;
      }
      if (!quiet) done();
    };
    const travel = (index: number) => {
      begin(store);
      going = 1;
      while (index < at && at) go(-1, 1);
      while (index > at && steps[at]) go(1, 1);
      done();
    };
    const done = () => {
      close();
      if (!s.u) bump(cell);
      if (!isOpen(store)) going = 0;
      else queueMicrotask(() => (going = 0));
    };
    const view = (k: number) => ({ get: () => {
      const v = cell.v(k);
      G.cur?.l.push(cell, k, v);
      return v;
    } });
    Object.defineProperties(this, { canUndo: view(0), canRedo: view(1), currentIndex: view(2) });
    run.set(this, {
      store,
      go,
      travel,
      end,
      at: () => at,
      steps: () => steps,
      typed: (v: number) => (typed = v),
      reset: () => {
        const had = !!at || !!steps.length;
        steps = [];
        at = 0;
        if (had) bump(cell);
      },
      destroy: () => {
        s.h?.delete(note);
        s.U?.delete(bumpCell);
        if (!s.U?.size) s.u = s.q = undefined;
      },
      flush: () => this.flush(),
    });
    // Bound so `const { undo } = h` still works, and hidden from Object.keys().
    for (const name of ["undo", "redo", "travelTo", "flush", "clear", "destroy"] as const) {
      if (typeof this[name] === "function")
        Object.defineProperty(this, name, { value: this[name].bind(this), writable: true, configurable: true });
    }
    const wrote: number[] = []; // wrote: G.gen before each write, nested writes too
    const bumpCell: any = () => {
      wrote.push(G.gen);
      bump(cell, s);
    };
    bumpCell.m = () => miss(cell, s, wrote.pop()!); // m: readers the write did not run
    if (active) {
      globalThis.addEventListener?.("beforeinput", onInput, true);
      globalThis.addEventListener?.("input", onInput, true);
      (s.h ||= new Set()).add(note);
      (s.U ||= new Set()).add(bumpCell); // U: history bumps, so two histories of one store both tell their readers
      s.u = () => s.U.forEach((f: () => void) => f());
      s.q = () => s.U.forEach((f: any) => f.m());
      s.in ||= new WeakSet();
      const ref = (s.r ||= new WeakRef(s));
      const walk = (v: any, seen: Set<any>) => {
        if (!v || typeof v !== "object" || seen.has(v)) return;
        seen.add(v);
        const n = v[NODE], other = n?.s;
        if (other && other !== s && other.x === n) {
          (other.up ||= new Set()).add(ref);
          return;
        }
        const o = n && n.s.x !== n ? n.o : v;
        if (Array.isArray(o) || !Object.getPrototypeOf(o) || Object.getPrototypeOf(o) === Object.prototype)
          for (const k of Object.keys(o)) walk((o as any)[k], seen);
      };
      walk(s.x.o, new Set());
    }
  }
}

const run = new WeakMap<History<any>, any>(); // run: the closures of one history, for methods and subclasses
