import { Store, StoreState } from "../core/store";
import { bare, close, G, isOpen, later, news, NODE, open, untracked } from "../core/store/engine";
import { isComputed } from "../core/computed-value";
import { isObj } from "../diff/walk";
import { copy, diff, join, shows, sum, swap, type Step } from "./steps";
import { debug } from "../utils/debug";
import { HistoryEntry, HistoryOptions } from "./types";

// The last `input` event, seen before any handler and across shadow roots. While
// it runs it has an `eventPhase`. Only typing in a text field has an `inputType`:
// checkboxes, sliders and <select> do not, and neither do tests that send a plain
// `new Event("input")`. (#470)
let input: InputEvent | undefined;
let inputs = 0; // how many so far, as a name for each
let old = ""; // old: the text of the field before it
let cut = false; // cut: it took more than one letter away
let held = false; // held: it deletes, as the event before it did
const onInput = (event: any) => {
  const field = event.composedPath()[0];
  const now = "" + (field.value ?? field.textContent);
  if (event.type === "beforeinput") {
    old = now;
    return;
  }
  held = [input, event].every((e: any) => /^d/.test(e?.inputType));
  input = event;
  inputs++;
  // The letters between what is the same at the start and at the end. An IME
  // replaces what it shows all the time: that is still the same word.
  if (event.isComposing) old = "";
  let start = 0;
  let end = 0;
  while (old[start] && old[start] === now[start]) start++;
  while (end < Math.min(old.length, now.length) - start && old.at(-1 - end) === now.at(-1 - end)) end++;
  cut = old.length - start - end > 1;
  old = "";
};

/**
 * Is every place where `now` differs from `last` one that differs from `before` too?
 * No when the step made a list longer or shorter: the comma that made a tag ends
 * the text before it, and the next text is a step of its own.
 */
const samePlace = (before: any, last: any, now: any): boolean =>
  before === last
    ? !diff(last, now, new Map())
    : !isObj(before) || !isObj(last) || !isObj(now) ||
      ((!Array.isArray(last) || before.length === last.length) &&
        Object.keys({ ...last, ...now }).every((key) =>
          samePlace((before as any)[key], (last as any)[key], (now as any)[key])
        ));

/** Before a write to `n`: each history can still see what was there. Also one of a store that has this one inside. */
const note = (n: any): void => {
  for (const r of G.lazy) {
    const slot: any = r.deref();
    if (slot && slot.s !== n.s) slot.walk(); // see engine.ts: this store may be inside of it
  }
  for (const { s } of [n, ...(n.s.up || [])]) s.h?.forEach((fn: any) => fn(n));
};

/**
 * The history writes down what each object had. Also after destroy(), so that its entries stay what they were: that ends
 * when nobody has it anymore. Not inside the constructor, where a function would keep it alive.
 */
const follow = (s: any, me: WeakRef<any>): void => {
  const mine = (n: any) => {
    const now = me.deref()?.now;
    if (!now) s.h.delete(mine);
    else if (!now.has(n.o)) now.set(n.o, [n, copy(n.o)]);
  };
  (s.h ||= new Set()).add(mine);
  G.note = note;
};

const STEPS = Symbol(); // what led to an entry. Two while someone types: the second one can still become a step of its own
const STATE = Symbol(); // its state, once someone read it
type Entry<T extends StoreState> = HistoryEntry<T> & { [STEPS]: Step[]; [STATE]?: T };

/** What `history()` returns. */
export class History<T extends StoreState> {
  // declare: the constructor sets these. Without it, the build writes a call for each.
  declare private ents: Entry<T>[]; // ents: entries
  declare private idx: number; // idx: currentIndex
  declare private max: number; // max: maxEntries
  declare private ms: number; // ms: throttleMs, or 0
  declare private stop?: (() => void) | null; // stop: ends the subscriptions
  declare private store: T & Store<T>;
  declare private away?: boolean; // away: it travels. What subscribers write meanwhile is no step
  declare private timer: any;
  declare private now: Step; // now: what was written since the last entry
  declare private wait: Step; // wait: with throttleMs, the part of it that subscribers know
  declare private open?: boolean; // open: the last entry is of a write whose subscribers still run
  declare private moved: any; // moved: who reads canUndo (0), canRedo (1), currentIndex (2) or entries (3) listens to this
  declare private count: number; // count: how often the list of entries changed
  declare private typed?: Entry<T> | false | null; // typed: the step that typing can still change
  declare private last?: number; // last: number of the input event that changed it last

  constructor(store: T & Store<T>, options: HistoryOptions = {}) {
    const ms = options.throttleMs!;
    // Keep all of it off Object.keys() and JSON.stringify().
    const hide = (key: string, value: any) =>
      Object.defineProperty(this, key, { value, writable: true, configurable: true });
    const fields = {
      store,
      ents: [],
      idx: -1,
      max: options.maxEntries || 50,
      ms: ms > 0 && ms < Infinity ? ms : 0, // 0 records each write at once, without a timer
      now: new Map(),
      wait: new Map(),
      moved: {
        w: new Set(),
        t: 0,
        v: (k: number) => [!!this.ents[this.idx - 1], !!this.ents[this.idx + 1], this.idx, this.count][k],
      },
      count: 0,
      stop: 0,
      away: 0,
      timer: 0,
      open: 0,
      typed: 0,
      last: 0,
    };
    for (const key in fields) hide(key, (fields as any)[key]);

    // On by default, not from NODE_ENV: the build of the library replaces that. (#106)
    if (options.active ?? true) {
      // The same function each time, so there is one of each for all histories.
      for (const name of ["beforeinput", "input"])
        globalThis.addEventListener?.(name, onInput, true);

      this.add(this.now);
      this.now = new Map();

      const { s } = (store as any)[NODE];
      follow(s, new WeakRef(this));
      // It reads the root keys, so it runs with others who read one, and computed() sees the new index before
      // they read it. `rec` hears of the store after those readers, so what they write belongs to the step.
      const stopLive = store.subscribe(() => {
        const o = bare(store);
        for (const k in o) if (!isComputed(o[k])) void store[k]; // a computed value stays lazy
        this.commit();
      });
      const stopRec = store.subscribe(() => {
        store.getState(); // it hears of every change, also of new stores inside
        untracked(() => {
          if (this.away) return;
          if (isOpen(store)) return later(store);
          this.commit();
          // Before `open` ends: what a reader of canUndo writes belongs to this step
          try {
            this.bump(s.w);
          } finally {
            this.open = false; // also when such a reader throws
          }
          this.dropEmpty();
          if (!this.ms || !this.now.size) return;
          join(this.wait, this.now);
          this.now = new Map();
          this.timer ||= setTimeout(() => this.flush(), this.ms);
        });
      });
      this.stop = () => (stopLive(), stopRec());
    }
    // The methods are bound, so that `const { undo } = h` and `@click=${h.undo}` work.
    // `this[key]` finds the method of a subclass first.
    for (const key of ["undo", "redo", "travelTo", "flush", "clear", "destroy", "getEntries", "getCurrentIndex"])
      hide(key, (this as any)[key].bind(this));
  }

  /**
   * Tells who reads canUndo and so on. `after` are the subscribers of the whole store, which still have to
   * run for this write: they hear of the history then, after `open` ends.
   */
  private bump(after?: Set<any>): void {
    const held = [...this.moved.w].filter((w) => after?.has(w) && !w.b);
    for (const w of held) w.b = 1;
    this.moved.t = ++G.gen;
    try {
      untracked(() => news([this.moved]));
    } finally {
      for (const w of held) w.b = 0;
    }
  }

  /** Records what was written since the last entry. Inside `batch()` the store is half way, so that waits. */
  private commit(): void {
    if (!this.stop || !this.now.size || this.away || this.ms || isOpen(this.store)) return;
    const step = this.now;
    this.now = new Map();
    untracked(() => {
      // A subscriber wrote while others of the same write still run: one entry.
      if (this.open) {
        const entry = this.ents[this.idx];
        join(entry[STEPS][1], step);
        this.renew(entry);
      } else this.open = this.record(step);
      // Live nav may have moved. Readers peek v(key); bump() still wakes them.
      this.moved.t = G.gen;
      this.moved.w.forEach((w: any) => (w.z = G.gen));
    });
  }

  /** Makes an entry of `step`, or adds it to what someone is typing. False when nothing is different. */
  private record(step: Step): boolean {
    if (!shows(step, this.store)) return this.quiet(step);
    // What someone types into a field is one step, until a pause of a second or
    // until anything else is written. A handler may write several places: those of
    // the first letter belong to the step. Taking more than one letter away at
    // once begins a step, so that the text before it is not lost. A click on
    // "bold" has an `inputType` too (`format...`): only `insert...` and `delete...` count.
    const typing = !this.ms && !!input?.eventPhase && /^(ins|del)/.test(input.inputType);
    const entry = this.ents[this.idx];
    const more = inputs === this.last; // more: this event changed the step already
    if (typing && entry === this.typed && (more || (!cut && Date.now() - entry.timestamp < 1000))) {
      let [first, second] = entry[STEPS];
      // second: what this event wrote, or all since letters are deleted. Without a first one, the step began with this event
      if (!more && !(held && first.size)) {
        first = sum(first, second);
        second = new Map();
      }
      const all = sum(second, step);
      const fits = [...first.keys(), ...all.keys()].every((o) => {
        const was = all.get(o)?.[1] || o;
        return samePlace(first.get(o)?.[1] || was, was, o);
      });
      const good = !first.size || (fits && shows(sum(first, all), this.store));
      // It does not fit, or is the old text again: the step keeps the text it had.
      if (more || fits || good) {
        second = good ? all : new Map();
        step = all;
        this.renew(entry);
      }
      entry[STEPS] = [first, second];
      if (good) {
        this.last = inputs;
        return true;
      }
    }
    this.add(step);
    this.typed = typing && this.ents[this.idx];
    this.last = inputs;
    return true;
  }

  /** The last entry is another one now. */
  private renew(entry: Entry<T>): void {
    entry.timestamp = Date.now();
    entry[STATE] = undefined;
    this.count++;
  }

  private add(step: Step): void {
    const state = () => (entry[STATE] ||= this.look(entry));
    const change = () => diff(this.look(entry, true), entry.state);
    const entry: Entry<T> = {
      timestamp: Date.now(),
      get state() {
        return state();
      },
      get diff() {
        return change();
      },
      [STEPS]: [new Map(), step],
    };
    this.ents.splice(++this.idx, Infinity, entry);
    if (this.ents[this.max]) {
      this.ents.shift();
      this.idx--;
    }
    this.count++;
  }

  /** A step that nobody sees is no entry. But objects may be others now, so those next to it have to know. */
  private quiet(step: Step): false {
    join(this.ents[this.idx]?.[STEPS][1], step);
    join(this.ents[this.idx + 1]?.[STEPS][0], step);
    return false;
  }

  // Someone typed, and then took it back: a step that changes nothing goes.
  private dropEmpty(): void {
    const { typed } = this;
    if (!typed || typed !== this.ents[this.idx] || !this.idx) return;
    const all = sum(...typed[STEPS]);
    if (shows(all, this.store)) return;
    this.typed = null;
    this.ents.pop();
    this.idx--;
    this.quiet(all);
    this.count++;
    this.bump();
  }

  /** The steps from here to an entry, with those that are no entry yet. */
  private way(index: number): Step[] {
    const { ents, idx } = this;
    const steps = (from: number, to: number) => ents.slice(from + 1, to + 1).flatMap((entry) => entry[STEPS]);
    return [this.now, this.wait, ...(index < idx ? steps(index, idx).reverse() : steps(idx, index))];
  }

  /** The state of an entry, or the one before it: goes there without telling anyone, takes a copy, and comes back. */
  private look(entry: Entry<T>, before?: boolean): T {
    const way = this.way(this.ents.indexOf(entry));
    if (before) way.push(...[...entry[STEPS]].reverse());
    for (const step of way) swap(step);
    try {
      return untracked(() => JSON.parse(JSON.stringify(bare(this.store))));
    } finally {
      for (const step of way.reverse()) swap(step);
    }
  }

  /**
   * End the current undo step now, for example on blur. The next write is then
   * a new step, also when someone goes on typing.
   */
  flush(): void {
    this.commit(); // in a subscriber, the write that it hears of may not be an entry yet
    this.typed = null;
    if (!this.stop) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const { wait } = this;
    this.wait = new Map();
    if (wait.size && this.record(wait)) this.bump();
  }

  /**
   * Travel to a specific point in history
   */
  travelTo(index: number): void {
    // First what is not recorded yet, so that redo() can bring it back.
    this.flush();
    if (!this.ents[index] || index === this.idx) return;

    this.open = false;
    this.away = true;
    const way = this.way(index);
    const nodes = way.flatMap((step) => [...step.values()]);
    this.idx = index; // before the writes, so that subscribers see it
    // All of it is one change, also in a store inside.
    for (const [n] of nodes) open(n.x);
    for (const step of way) swap(step, true);
    this.now = new Map(); // these writes are steps of other histories only
    nodes.forEach(() => {
      try {
        close();
      } catch (error) {
        debug.error("history", "Travel error:", error);
      }
    });
    this.away = false;
    this.quiet(this.now); // what subscribers wrote is no step
    this.now = new Map();
    this.bump();
  }

  /** Undo the last change: go back one entry. Does nothing at the first entry. */
  undo(): void {
    this.flush();
    if (this.idx > 0) this.travelTo(this.idx - 1);
  }

  /** Redo what `undo()` took back: go forward one entry. Does nothing at the last entry. */
  redo(): void {
    this.flush();
    if (this.ents[this.idx + 1]) this.travelTo(this.idx + 1);
  }

  /**
   * Get all history entries. Returns the live array, not a snapshot.
   */
  getEntries(): HistoryEntry<T>[] {
    return this.read(3), this.ents;
  }

  /**
   * Get the current index in history
   */
  getCurrentIndex(): number {
    return this.read(2);
  }

  get entries(): HistoryEntry<T>[] {
    return this.getEntries();
  }

  get currentIndex(): number {
    return this.getCurrentIndex();
  }

  get canUndo(): boolean {
    return this.read(0);
  }

  get canRedo(): boolean {
    return this.read(1);
  }

  /** Records a write first, so nobody sees an old index. Who reads hears when this value is another one. */
  private read(key: number): any {
    this.commit();
    const value = this.moved.v(key);
    G.cur?.l.push(this.moved, key, value);
    return value;
  }

  /**
   * Clear all history entries except the current one
   */
  clear(): void {
    this.flush();
    this.open = false;
    if (!this.ents[1]) return;
    this.ents = [this.ents[this.idx]];
    this.idx = 0;
    this.count++; // who reads `entries` hears of it
    this.bump();
  }

  /**
   * Remove subscription to store updates
   */
  destroy(): void {
    if (this.timer) clearTimeout(this.timer);
    this.commit();
    if (!this.stop) return;
    this.stop();
    this.stop = null;
    this.bump(); // the last write, when a subscriber of it calls this
  }
}
