import { Store, StoreState } from "../core/store";
import { assign, bare, G, isOpen, later, NODE, untracked } from "../core/store/engine";
import { isComputed } from "../core/computed-value";
import { diffSnapshots, isObj } from "../diff/walk";
import { bump as bumpPulse, pulse } from "./pulse";
import { met, restore, snapshot } from "./snapshot";
import { DiffResult } from "../types";
import { debug } from "../utils/debug";
import { HistoryEntry, HistoryOptions } from "./types";

const step = (h: any, by: -1 | 1): void => {
  h.flush();
  const to = h.idx + by;
  if (h.ents[to]) {
    if (process.env.NODE_ENV !== "production" && h.debugEnabled) {
      debug.log("history", `${by < 0 ? "Undo" : "Redo"}: from ${h.idx} to ${to}`);
    }
    h.travelTo(to);
  }
};

/** The computed values below the root, with the way to them: a state that is JSON has none. */
type Place = [path: string[], value: any];
const computedIn = (value: any, deep: boolean, path: string[] = [], out: Place[] = [], seen = new Set()): Place[] => {
  value = bare(value);
  if (isComputed(value)) out.push([path, value]);
  else if (value && typeof value === "object" && !seen.has(value) && (deep || !path.length)) {
    seen.add(value);
    for (const key of Object.keys(value))
      computedIn(Object.getOwnPropertyDescriptor(value, key)!.value, deep, [...path, key], out, seen);
  }
  return out;
};

// The last `input` event, seen before any handler and across shadow roots. While
// it runs it has an `eventPhase`. Only typing in a text field has an `inputType`:
// checkboxes, sliders and <select> do not, and neither do tests that send a plain
// `new Event("input")`. (#470)
let input: InputEvent | undefined;
let inputs = 0; // how many so far, as a name for each
let old: string | null = null; // old: the text of the field before it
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
  let start = 0;
  let end = 0;
  const size = old === null || event.isComposing ? 0 : old.length;
  const both = Math.min(size, now.length);
  while (start < both && old![start] === now[start]) start++;
  while (end < both - start && old![size - 1 - end] === now[now.length - 1 - end]) end++;
  cut = size - start - end > 1;
  old = null;
};

/**
 * Is every place where `now` differs from `last` one that differs from `before` too?
 * No when the step made a list longer or shorter: the comma that made a tag ends
 * the text before it, and the next text is a step of its own.
 */
const samePlace = (before: any, last: any, now: any): boolean =>
  before === last
    ? last === now
    : !isObj(before) || !isObj(last) || !isObj(now) ||
      ((!Array.isArray(last) || before.length === last.length) &&
        Object.keys({ ...last, ...now }).every((key) =>
          samePlace((before as any)[key], (last as any)[key], (now as any)[key])
        ));

/** What `history()` returns. */
export class History<T extends StoreState> {
  private ents: HistoryEntry<T>[] = []; // ents: entries
  private idx: number = -1; // idx: currentIndex
  // declare: the constructor sets these. Without it, the build writes a call for each.
  declare private maxEntries: number;
  declare private throttleMs: number;
  declare private active: boolean;
  declare private debugEnabled: boolean;
  declare private unsubscribe?: (() => void) | null;
  declare private store: T & Store<T>;
  private isTimeTraveling = false;
  private throttleTimer: ReturnType<typeof setTimeout> | null = null;
  private throttlePending = false;
  // Detached snapshot of the last state history observed. Subscriber `prev` and
  // `getState()` share nested object identity, so in-place writes rewrite both.
  private lastProcessedState: any;
  private open = false; // open: the last entry is of a write whose subscribers still run
  private places = new WeakMap<object, Place[]>(); // places: computed values at the time of an entry
  // moved: pulse cell. v(key) is canUndo / canRedo / currentIndex / count.
  // Not createStore + computed: keeps Node/Proxy and the computed factory off the history graph.
  private moved = pulse({
    u: () => !!this.ents[this.idx - 1],
    r: () => !!this.ents[this.idx + 1],
    i: () => this.idx,
    c: () => this.count,
  });
  private bump = (later?: Set<any>) =>
    untracked(() => {
      const gen = G.gen;
      bumpPulse(this.moved, later);
      if (this.at === gen && G.gen === gen + 1) this.at++; // nobody wrote anything meanwhile
    });
  private at = -1; // at: the last write that was looked at
  private count = 0; // count: how often the list of entries changed
  private typed: HistoryEntry<T> | null = null; // typed: the step that typing can still change
  private last = 0; // last: number of the input event that changed it last
  private was: any = null; // was: the state before that event, or before the letters that were deleted

  constructor(store: T & Store<T>, options: HistoryOptions = {}) {
    this.store = store;
    this.maxEntries = options.maxEntries || 50;
    // Non-finite and <= 0 keep the original immediate, timer-free recording path.
    const ms = options.throttleMs!;
    this.throttleMs = Number.isFinite(ms) && ms > 0 ? ms : 0;
    // Default active: importing jods/history opts into recording (undo/redo in
    // production too). Pass `{ active: false }` to disable. Do not key off
    // NODE_ENV - the library build replaces it with "production", which would
    // silently disable history in every consumer bundle. (#106)
    this.active = options.active ?? true;
    // Gate debug so production builds can DCE debug.log paths. (#103)
    this.debugEnabled =
      process.env.NODE_ENV !== "production" && (options.debug ?? false);

    if (this.active) {
      // The same function each time, so there is one of each for all histories.
      for (const name of ["beforeinput", "input"])
        globalThis.addEventListener?.(name, onInput, true);

      // Record initial state immediately
      const initialState = store.getState();
      this.lastProcessedState = snapshot(initialState);

      // Debug log
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Initial state:", initialState);
      }

      // Add initial state as first entry
      this.addEntry(initialState, null, this.lastProcessedState);

      // Subscribe to store changes. Root-key reads put `live` with other key
      // listeners, so computed() sees the new index before they read it. `rec`
      // hears the store after those readers, so a nested write is its own step.
      const who = (store as any)[NODE].s.w;
      const live = () => {
        const raw = bare(store);
        for (const k in store) {
          // Unread computed() and native getters stay lazy: touching store[k] would run them.
          if (Object.getOwnPropertyDescriptor(raw, k)?.get || isComputed(raw[k])) continue;
          void store[k];
        }
        this.commit();
      };
      const rec = () => {
        const currentState = store.getState(); // it hears of every change, also of new stores inside
        untracked(() => {
          if (this.isTimeTraveling) return;
          if (isOpen(store)) return later(store);
          this.commit();
          // Before `open` ends: what a reader of canUndo writes belongs to this step
          try {
            this.bump(who);
          } finally {
            this.open = false; // also when such a reader throws
          }
          this.dropEmpty();
          if (this.throttleMs <= 0) return;
          const next = snapshot(currentState, this.lastProcessedState);
          if (next === this.lastProcessedState) return this.recall();
          this.lastProcessedState = next;
          this.scheduleCapture();
        });
      };
      G.d?.(live); // development: no migration hint for history's own subscriber
      const stopLive = store.subscribe(live);
      const stopRec = store.subscribe(rec);
      this.unsubscribe = () => (stopLive(), stopRec());
    }
    this.hideInternals();
  }

  // Keep these off Object.keys() and JSON.stringify(). The methods are bound, so
  // that `const { undo } = h` and `@click=${h.undo}` work. `this[key]` finds the
  // method of a subclass first.
  private hideInternals(): void {
    for (const key of [
      ...Object.keys(this), // the fields above
      "undo",
      "redo",
      "travelTo",
      "flush",
      "clear",
      "destroy",
      "getEntries",
      "getCurrentIndex",
    ]) {
      const value = (this as any)[key];
      Object.defineProperty(this, key, {
        value: typeof value === "function" ? (value as any).bind(this) : value,
        writable: true,
        enumerable: false,
        configurable: true,
      });
    }
  }

  /** Records what was written since the last entry. Inside `batch()` the store is half way, so that waits. */
  private commit(): void {
    if (!this.active || this.isTimeTraveling || !this.unsubscribe || this.throttleMs > 0 || isOpen(this.store) || this.at === G.gen)
      return;
    this.at = G.gen; // nothing was written since: nothing to look for
    untracked(() => {
      const next = snapshot(this.store.getState(), this.lastProcessedState);
      if (next === this.lastProcessedState) return this.recall();
      this.lastProcessedState = next;
      // A subscriber wrote while others of the same write still run: one entry.
      if (this.open && this.idx >= 0) this.replaceOpen(next);
      else {
        this.captureCurrentState(next);
        this.open = true;
      }
      // Live nav may have moved. Readers peek v(key); bump() still wakes them.
      this.moved.t = G.gen;
      this.moved.w.forEach((w) => (w.z = G.gen));
    });
  }

  private replaceOpen(state: T): void {
    const entry = this.ents[this.idx];
    entry.state = state;
    entry.timestamp = Date.now();
    const prev = this.ents[this.idx - 1]?.state;
    const diff = prev && diffSnapshots(prev, state);
    if (diff) entry.diff = diff;
    else delete entry.diff;
    this.remember(entry);
  }

  private remember(entry: HistoryEntry<T>): void {
    this.count++;
    this.recall(entry);
  }

  // Which computed values the store has. Also when only one of them was put in or replaced: that is no entry of its own.
  private recall(entry = this.ents[this.idx]): void {
    if (entry) this.places.set(entry, computedIn(this.store, met.fn));
  }

  // One entry when the window ends.
  private scheduleCapture(): void {
    this.throttlePending = true;
    if (this.throttleTimer !== null) {
      return;
    }

    this.throttleTimer = setTimeout(() => {
      this.throttleTimer = null;
      this.flush();
    }, this.throttleMs);
  }

  // Someone typed, and then took it back: a step that changes nothing goes.
  private dropEmpty(): void {
    if (!this.typed || this.typed !== this.ents[this.idx] || this.typed.diff || !this.idx)
      return;
    this.typed = null;
    this.ents.pop();
    this.idx--;
    this.count++;
    this.bump();
  }

  /**
   * End the current undo step now, for example on blur. The next write is then
   * a new step, also when someone goes on typing.
   */
  flush(): void {
    this.commit(); // in a subscriber, the write that it hears of may not be an entry yet
    this.typed = null;
    if (!this.throttlePending) {
      return;
    }

    this.cancelPendingCapture();

    // destroy() unsubscribes; never write history after teardown.
    if (!this.unsubscribe) {
      return;
    }

    // What subscribers last saw: inside batch() the store itself is half way.
    this.captureCurrentState(this.lastProcessedState);
    this.bump();
  }

  private cancelPendingCapture(): void {
    this.throttlePending = false;
    if (this.throttleTimer) clearTimeout(this.throttleTimer);
    this.throttleTimer = null;
  }

  // Capture the current state and add it to history if it's different
  // `snap` is a snapshot the caller already took of the current state.
  private captureCurrentState(snap?: any): void {
    const currentState = snap ?? this.store.getState();

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", "Capturing state:", currentState);
    }

    // Last stored entry is already a deep clone, so nested identity cannot
    // make the previous snapshot look identical to the live state.
    const previousEntry = this.ents[this.idx];
    const previousState = previousEntry?.state;

    if (!previousState) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "No previous state, adding entry directly");
      }
      this.addEntry(currentState, null);
      return;
    }

    // Normal mode - check if state actually changed
    const next = snap ?? snapshot(currentState, previousState);
    let diffResult = diffSnapshots(previousState, next);

    // No diff can still mean reordered keys, which are recorded.
    if (!diffResult && snapshot(next, previousState) === previousState) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "State unchanged, skipping");
      }
      this.recall();
      return;
    }

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", "Adding entry with diff:", diffResult);
    }

    // What someone types into a field is one step, until a pause of a second or
    // until anything else is written. A handler may write several places: those of
    // the first letter belong to the step. Taking more than one letter away at
    // once begins a step, so that the text before it is not lost. A click on
    // "bold" has an `inputType` too (`format...`): only `insert...` and `delete...` count.
    const typing =
      !this.throttleMs && !!input?.eventPhase && /^(ins|del)/.test(input.inputType);
    if (typing && previousEntry === this.typed) {
      const more = inputs === this.last; // more: this event changed the step already
      if (more || (!cut && Date.now() - previousEntry!.timestamp < 1000)) {
        const before = this.ents[this.idx - 1]?.state;
        if (!more && !(held && this.was)) this.was = previousState;
        // Without `was`, the step began with this event
        if (!this.was || (diffSnapshots(before, next) && samePlace(before, this.was, next))) {
          this.last = inputs;
          this.replaceOpen(next);
          return;
        }
        // It does not fit, or is the old text again: the step keeps the text it had.
        if (more || samePlace(before, this.was, next)) {
          this.replaceOpen(this.was);
          diffResult = diffSnapshots(this.was, next);
        }
      }
    }

    // Add new entry
    this.addEntry(next, diffResult as DiffResult, next);
    this.typed = typing ? this.ents[this.idx] : null;
    this.last = inputs;
    this.was = undefined;
  }

  private addEntry(
    state: T,
    diffObj: DiffResult | null,
    snap: any = snapshot(state, this.ents[this.idx]?.state)
  ): void {
    const entry: HistoryEntry<T> = {
      // Detached from the store; shares unchanged parts with the last entry
      state: snap,
      timestamp: Date.now(),
    };

    if (diffObj) {
      entry.diff = diffObj;
    }

    // If we're in the middle of the history, truncate future entries
    if (this.idx < this.ents.length - 1) {
      this.ents = this.ents.slice(0, this.idx + 1);
    }

    // Add the new entry
    this.ents.push(entry);
    this.idx = this.ents.length - 1;

    this.remember(entry);

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", `Added entry ${this.idx}:`, entry);
      debug.log("history", `Total entries: ${this.ents.length}`);
    }

    // Regular behavior - Remove oldest entries if we exceed maxEntries
    if (this.ents.length > this.maxEntries) {
      this.ents = this.ents.slice(-this.maxEntries);
      this.idx = this.ents.length - 1;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Removed the oldest entries");
      }
    }

  }

  /**
   * Travel to a specific point in history
   */
  travelTo(index: number): void {
    // Commit any coalesced mutation first so travel cannot be overwritten by a
    // stale timer, and so undo/redo see the latest store state as a real entry.
    this.flush();

    if (
      index < 0 ||
      index >= this.ents.length ||
      index === this.idx ||
      !this.active
    ) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", `Invalid travel to ${index}`);
      }
      return;
    }

    this.open = false;
    this.isTimeTraveling = true;

    try {
      const targetEntry = this.ents[index];

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", `Traveling to index ${index}:`, targetEntry.state);
      }

      // Create clean copy to avoid reference issues
      const stateCopy = restore(
        targetEntry.state,
        JSON.parse(JSON.stringify(targetEntry.state))
      );

      // Keys added since then go. Values that are not data, such as functions,
      // are in no entry and stay.
      const added = Object.keys(this.ents[this.idx].state).filter(
        (key) => !Object.hasOwn(stateCopy, key)
      );
      for (const key of added) stateCopy[key] = undefined;

      // Publish the destination index before the writes, so subscribers that
      // read canUndo / currentIndex during the restore already see it.
      this.idx = index;

      const places = this.places.get(targetEntry) || [];

      // Every value changes in one step. A subscriber that throws must not stop
      // the rest of the restore, so the first error waits until the end.
      let failed: unknown[] | undefined;
      const attempt = (change: () => unknown) => {
        try {
          change();
        } catch (error) {
          failed ||= [error];
        }
      };
      attempt(() => assign(this.store, stateCopy));
      for (const key of added) attempt(() => delete (this.store as any)[key]);

      // JSON has no computed values: put those back that were there.
      for (const [path, value] of places) {
        const key = path[path.length - 1];
        const at = path.slice(0, -1).reduce((x: any, k) => x?.[k], this.store);
        if (at && typeof at === "object" && bare(at)[key] !== value) attempt(() => (at[key] = value));
      }

      // Snapshot after restore so later comparisons match the live store,
      // including computed keys that JSON snapshots omit as functions.
      this.lastProcessedState = snapshot(this.store.getState(), targetEntry.state);
      this.at = G.gen;
      if (failed) throw failed[0];
    } catch (error) {
      debug.error("history", "Travel error:", error);
    } finally {
      // Store writes during travel notify synchronously, so recording can
      // resume as soon as restore finishes. A delayed clear dropped the next
      // edit when it landed in the same turn as undo()/redo()/travelTo().
      this.isTimeTraveling = false;
      this.bump();
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Time travel complete");
      }
    }
  }

  /** Undo the last change: go back one entry. Does nothing at the first entry. */
  undo(): void {
    step(this, -1);
  }

  /** Redo what `undo()` took back: go forward one entry. Does nothing at the last entry. */
  redo(): void {
    step(this, 1);
  }

  /**
   * Get all history entries. Returns the live array, not a snapshot.
   */
  getEntries(): HistoryEntry<T>[] {
    this.look();
    return this.ents;
  }

  /**
   * Get the current index in history
   */
  getCurrentIndex(): number {
    return this.active ? this.look(2) : this.idx;
  }

  get entries(): HistoryEntry<T>[] {
    return this.getEntries();
  }

  get currentIndex(): number {
    return this.getCurrentIndex();
  }

  get canUndo(): boolean {
    this.look(0);
    return !!this.ents[this.idx - 1];
  }

  get canRedo(): boolean {
    this.look(1);
    return !!this.ents[this.idx + 1];
  }

  /**
   * Record a live write first so a reader never sees an old index.
   * A tracked reader notes the pulse key; changed() peeks that key only.
   * rec() bumps the pulse after each write, so a reader on another store
   * still hears this one.
   */
  private look(key = 3): number {
    this.commit();
    if (G.cur?.l) G.cur.l.push(this.moved, key, this.moved.v(key));
    return this.idx;
  }

  /**
   * Clear all history entries except the current one
   */
  clear(): void {
    // Drop the timer so a late flush cannot append after the reset. Capture the
    // live state first so the kept entry matches the store.
    this.flush();
    this.open = false;

    // Already a single current snapshot: skip the no-op notify.
    if (!this.ents[1]) {
      return;
    }

    this.ents = [this.ents[this.idx]];
    this.idx = 0;
    this.count++; // who reads `entries` hears of it

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", "Cleared all entries except current");
    }

    this.bump();
  }

  /**
   * Remove subscription to store updates
   */
  destroy(): void {
    this.cancelPendingCapture();
    this.commit();

    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
      this.bump(); // the last write, when a subscriber of it calls this

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Destroyed");
      }
    }

  }
}
