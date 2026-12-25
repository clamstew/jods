import { Store, StoreState } from "../core/store";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../core/store/subscriber-bag";
import { flushPendingComputedSubscribers } from "../core/store/signal";
import { diffSnapshots, isObj } from "../diff/walk";
import { snapshot } from "./snapshot";
import { DiffResult } from "../types";
import { debug } from "../utils/debug";
import { HistoryEntry, HistoryOptions, IHistory } from "./types";
import {
  getComputedKeys,
  getComputedDefinition,
  setStoreHistoryIndex,
  setNestedValue,
} from "./computed-registry";

// The old names (`back`, `canBack`, ...) and the new ones both end here, and
// never call each other. So an app that replaced one of them, or added its own
// `undo()` that calls `back()`, gets one step and no endless loop.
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

const canStep = (h: any, by: -1 | 1): boolean => {
  h.trackNav();
  return !!h.ents[h.idx + by];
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
  held = [input, event].every((e) => /^d/.test(e?.inputType));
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

/**
 * History implementation providing time-travel capabilities for stores
 */
export class History<T extends StoreState> implements IHistory<T> {
  private ents: HistoryEntry<T>[] = []; // ents: entries
  private idx: number = -1; // idx: currentIndex
  private maxEntries: number;
  private throttleMs: number;
  private active: boolean;
  private debugEnabled: boolean;
  private unsubscribe: (() => void) | null = null;
  private store: T & Store<T>;
  private isTimeTraveling = false;
  private throttleTimer: ReturnType<typeof setTimeout> | null = null;
  private throttlePending = false;
  // Detached snapshot of the last state history observed. Subscriber `prev` and
  // `getState()` share nested object identity, so in-place writes rewrite both.
  private lastProcessedState: any;
  private navSubs = new Set<() => void>(); // navSubs: navigation subscribers
  private rec: (() => void) | null = null; // rec: record subscriber
  private open = false; // open: unsealed entry for the in-flight store write
  private pre: (() => void) | null = null; // pre: pre-notify record hook
  private sigs: Map<string, any> | null = null; // sigs: store signals map
  private setSig: Map<string, any>["set"] | null = null; // setSig: original signals.set
  private typed: HistoryEntry<T> | null = null; // typed: the step that typing can still change
  private last = 0; // last: number of the input event that changed it last
  private was: any; // was: the state before that event, or before the letters that were deleted

  constructor(store: T & Store<T>, options: HistoryOptions = {}) {
    this.hideInternals();
    this.store = store;
    this.maxEntries = options.maxEntries || 50;
    // Non-finite and <= 0 keep the original immediate, timer-free recording path.
    const throttleMs = options.throttleMs;
    this.throttleMs =
      typeof throttleMs === "number" &&
      Number.isFinite(throttleMs) &&
      throttleMs > 0
        ? throttleMs
        : 0;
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
      this.addEntry(initialState, null, false, this.lastProcessedState);

      // Subscribe to store changes - global subscriber to catch all signal changes
      const rec = () => { // rec: record subscriber
        // Read getState() before the time-travel guard. Capture later calls
        // json()/diff(), which evaluates computed() keys and can leave this
        // listener attached only to those computeds. Returning first would
        // skip the whole-store read and drop unrelated writes after travel
        // until a computed dependency changes. (#201)
        const currentState = store.getState();
        // subscribe retrack clears this listener from globals for the duration
        // of rec(). Put it back so a nested write during notifyNav still
        // reaches history and can requeue after this callback finishes.
        this.armRecordSub();

        if (this.isTimeTraveling) {
          if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
            debug.log("history", "Ignoring update during time travel");
          }
          return;
        }
        // persist/local is taking over what another tab saved, key by key. It calls
        // this again when all of it is there, so that it is one step. (#461)
        // destroy() can come in between.
        if (!this.rec) return;
        const bq = (this.store as any)[Symbol.for("jods.sc")]?.bq; // bq: batchQueues
        if (bq && !("u" in bq) && !this.throttleMs) { // u: undo, only in a batch()
          bq.p.add(rec);
          return;
        }

        // Compare against a detached snapshot. Nested in-place mutations keep
        // the same array/object identity on both subscriber arguments.
        const next = snapshot(currentState, this.lastProcessedState);

        if (next === this.lastProcessedState) {
          // Pre-notify commit already stored this write. Seal it so a later
          // subscriber write appends instead of replacing the open entry.
          // History-only readers are not store-notified (`navSubs` on `_fx`),
          // so they still need this wave's navigation notify.
          const sealed = this.open;
          this.open = false;
          if (sealed && !this.dropEmpty()) this.notifyNav(false, true);
          if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
            debug.log("history", "Duplicate state detected, skipping");
          }
          return;
        }

        if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
          debug.log("history", "Store updated:", currentState);
        }

        this.lastProcessedState = next;

        // Capture current state (or coalesce into the open throttle window)
        this.scheduleCapture(next);
        this.open = false;
      };
      this.rec = rec;
      this.unsubscribe = store.subscribe(rec);
      this.watchWrites();
    }
  }

  // Keep these off Object.keys() and JSON.stringify(). The methods are bound, so
  // that `const { undo } = h` and `@click=${h.undo}` work. `this[key]` finds the
  // method of a subclass first.
  private hideInternals(): void {
    for (const key of [
      "ents",
      "idx",
      "navSubs",
      "rec",
      "open",
      "pre",
      "sigs",
      "setSig",
      "typed",
      "last",
      "was",
      "undo",
      "redo",
      "back",
      "forward",
      "travelTo",
      "flush",
      "clear",
      "destroy",
      "getEntries",
      "getCurrentIndex",
    ]) {
      const value = (this as any)[key];
      Object.defineProperty(this, key, {
        value: typeof value === "function" ? value.bind(this) : value,
        writable: true,
        enumerable: false,
        configurable: true,
      });
    }
  }

  // Retrack drops a global listener until the callback returns. Nested writes
  // from navigation subscribers run in that window, so re-arm globals here
  // without rewriting the store's subscriber maps.
  private armRecordSub(): void {
    const rec = this.rec; // rec: record subscriber
    const sc = rec && (this.store as any)[Symbol.for("jods.sc")]; // sc: storeCtx
    if (sc) sc.globals.add(rec);
  }

  // Commit the live write before key subscribers run, and keep that entry open
  // until rec() so a nested write in the same wave replaces it instead of
  // appending. Signal writes run before store subscribers, including readers
  // registered before history().
  private watchWrites(): void {
    const sc = (this.store as any)[Symbol.for("jods.sc")]; // sc: storeCtx
    if (!sc?.signals) return;
    this.sigs = sc.signals;
    this.pre = () => {
      // Runs inside whatever read or write touched the signal. What it reads
      // is not that reader's dependency.
      const sub = getCurrentSubscriber();
      setCurrentSubscriber(null);
      try {
        this.commitLive();
      } finally {
        setCurrentSubscriber(sub);
      }
    };
    for (const sig of sc.signals.values()) this.watchSig(sig);
    this.setSig = sc.signals.set.bind(sc.signals);
    sc.signals.set = (key: string, sig: any) => {
      this.watchSig(sig);
      const out = this.setSig!(key, sig);
      this.pre?.();
      return out;
    };
  }

  private watchSig(sig: any): void {
    const read = sig?.[0];
    if (read?.subscribers && this.pre) read.subscribers.add(this.pre);
  }

  private commitLive(): void {
    if (
      !this.active ||
      this.isTimeTraveling ||
      !this.unsubscribe ||
      this.throttleMs > 0
    )
      return;
    const sc = (this.store as any)[Symbol.for("jods.sc")]; // sc: storeCtx
    // sq: storeQuiet; bq without u: persist/local is not done, see rec()
    if (sc?.[Symbol.for("jods.sq")] || (sc?.bq && !("u" in sc.bq))) return;
    const next = snapshot(this.store.getState(), this.lastProcessedState);
    if (next === this.lastProcessedState) return;
    this.lastProcessedState = next;
    if (this.open && this.idx >= 0) {
      this.replaceOpen(next);
      this.notifyNav(true);
      return;
    }
    this.captureCurrentState(true, next);
    this.open = true;
  }

  private replaceOpen(state: T): void {
    const entry = this.ents[this.idx];
    entry.state = state;
    entry.timestamp = Date.now();
    const prev = this.idx > 0 ? this.ents[this.idx - 1].state : null;
    const diff = prev && diffSnapshots(prev, state);
    if (diff) entry.diff = diff;
    else delete entry.diff;
  }

  // Immediate path when throttleMs is disabled; otherwise coalesce until the window ends.
  private scheduleCapture(snap: any): void {
    if (this.throttleMs <= 0) {
      this.captureCurrentState(false, snap);
      return;
    }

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
  private dropEmpty(): boolean {
    if (!this.typed || this.typed !== this.ents[this.idx] || this.typed.diff || !this.idx)
      return false;
    this.typed = null;
    this.ents.pop();
    setStoreHistoryIndex(this.store, --this.idx);
    this.notifyNav();
    return true;
  }

  /**
   * End the current undo step now, for example on blur. The next write is then
   * a new step, also when someone goes on typing.
   */
  flush(): void {
    this.typed = null;
    if (!this.throttlePending) {
      return;
    }

    this.throttlePending = false;
    if (this.throttleTimer !== null) {
      clearTimeout(this.throttleTimer);
      this.throttleTimer = null;
    }

    // destroy() unsubscribes; never write history after teardown.
    if (!this.unsubscribe) {
      return;
    }

    // What subscribers last saw: inside batch() the store itself is half way.
    this.captureCurrentState(false, this.lastProcessedState);
  }

  private cancelPendingCapture(): void {
    this.throttlePending = false;
    if (this.throttleTimer !== null) {
      clearTimeout(this.throttleTimer);
      this.throttleTimer = null;
    }
  }

  // Capture the current state and add it to history if it's different
  // `snap` is a snapshot the caller already took of the current state.
  private captureCurrentState(pre = false, snap?: any): void {
    const currentState = snap ?? this.store.getState();

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", "Capturing state:", currentState);
    }

    // Last stored entry is already a deep clone, so nested identity cannot
    // make the previous snapshot look identical to the live state.
    const previousEntry =
      this.ents.length > 0 ? this.ents[this.idx] : null;

    const previousState = previousEntry ? previousEntry.state : null;

    if (!previousState) {
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "No previous state, adding entry directly");
      }
      this.addEntry(currentState, null, pre);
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
          if (pre || !this.dropEmpty()) this.notifyNav(pre);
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
    this.addEntry(next, diffResult as DiffResult, pre, next);
    this.typed = typing ? this.ents[this.idx] : null;
    this.last = inputs;
    this.was = undefined;
  }

  private addEntry(
    state: T,
    diffObj: DiffResult | null,
    pre = false,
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

    // Update the store's history index in the computed registry
    // This allows computed definitions to be versioned with history
    setStoreHistoryIndex(this.store, this.idx);

    if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
      debug.log("history", `Added entry ${this.idx}:`, entry);
      debug.log("history", `Total entries: ${this.ents.length}`);
    }

    // Regular behavior - Remove oldest entries if we exceed maxEntries
    if (this.ents.length > this.maxEntries) {
      const overflow = this.ents.length - this.maxEntries;
      this.ents = this.ents.slice(overflow);
      this.idx = this.ents.length - 1;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", `Removed ${overflow} oldest entries`);
      }
    }

    this.notifyNav(pre);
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
      const stateCopy = JSON.parse(JSON.stringify(targetEntry.state));

      // Keys added since then go. Values that are not data, such as functions,
      // are in no entry and stay.
      const added = Object.keys(this.ents[this.idx].state).filter(
        (key) => !Object.hasOwn(stateCopy, key)
      );
      for (const key of added) stateCopy[key] = undefined;

      // Publish the destination index before setState so subscribers that
      // read canUndo / currentIndex during the restore already see it.
      this.idx = index;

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
      attempt(() => this.store.setState(stateCopy));
      for (const key of added) attempt(() => delete (this.store as any)[key]);

      // Re-apply computed property definitions that were active at this history index
      // This ensures computed properties work correctly after time-travel
      this.restoreComputedProperties(index);

      // Snapshot after restore so later comparisons match the live store,
      // including computed keys that JSON snapshots omit as functions.
      this.lastProcessedState = snapshot(this.store.getState(), targetEntry.state);
      if (failed) throw failed[0];
    } catch (error) {
      debug.error("history", "Travel error:", error);
    } finally {
      // Store writes during travel notify synchronously, so recording can
      // resume as soon as restore finishes. A delayed clear dropped the next
      // edit when it landed in the same turn as undo()/redo()/travelTo().
      this.isTimeTraveling = false;
      this.notifyNav();
      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Time travel complete");
      }
    }
  }

  /**
   * Restore computed properties after time-travel.
   * Re-applies computed definitions that were active at the given history index.
   * Supports both direct properties and nested paths (e.g., "stats.total").
   */
  private restoreComputedProperties(historyIndex: number): void {
    // Update the store's history index in the registry
    setStoreHistoryIndex(this.store, historyIndex);

    // Get all computed property paths for this store
    const computedPaths = getComputedKeys(this.store);

    if (this.debugEnabled && computedPaths.length > 0) {
      debug.log(
        "history",
        `Restoring ${computedPaths.length} computed properties:`,
        computedPaths
      );
    }

    // Re-apply each computed definition
    for (const path of computedPaths) {
      const computedValue = getComputedDefinition(this.store, path, historyIndex);

      if (computedValue) {
        // Check if this is a nested path
        if (path.includes(".")) {
          // Nested paths like "stats.total", unless "stats" itself is gone
          if (path.split(".")[0] in this.store)
            setNestedValue(this.store, path, computedValue);
        } else {
          // Direct property assignment
          (this.store as any)[path] = computedValue;
        }

        if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
          debug.log("history", `Restored computed property: ${path}`);
        }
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

  /** @deprecated Use `undo()`. This name goes away in jods 5. */
  back(): void {
    step(this, -1);
  }

  /** @deprecated Use `redo()`. This name goes away in jods 5. */
  forward(): void {
    step(this, 1);
  }

  /**
   * Get all history entries. Returns the live array, not a snapshot.
   */
  getEntries(): HistoryEntry<T>[] {
    this.trackNav();
    return this.ents;
  }

  /**
   * Get the current index in history
   */
  getCurrentIndex(): number {
    this.trackNav();
    return this.idx;
  }

  get entries(): HistoryEntry<T>[] {
    return this.getEntries();
  }

  get currentIndex(): number {
    return this.getCurrentIndex();
  }

  get canUndo(): boolean {
    return canStep(this, -1);
  }

  get canRedo(): boolean {
    return canStep(this, 1);
  }

  /** @deprecated Use `canUndo`. This name goes away in jods 5. */
  get canBack(): boolean {
    return canStep(this, -1);
  }

  /** @deprecated Use `canRedo`. This name goes away in jods 5. */
  get canForward(): boolean {
    return canStep(this, 1);
  }

  // Record the active jods tracker so render/computed/onUpdate re-run when
  // history records, travels, or clears. `_j` trackers also stash this set on
  // `_fx` so retrack and element teardown can detach without leaking.
  private trackNav(): void {
    const sub = getCurrentSubscriber();
    if (!sub) return;
    this.navSubs.add(sub);
    const tracked = sub as any;
    if (tracked._j) (tracked._fx || (tracked._fx = new Set())).add(this.navSubs); // _j: jods store tracker; _fx: foreign subscription sets
  }

  private notifyNav(pre = false, sealed = false): void {
    const sc = (this.store as any)[Symbol.for("jods.sc")]; // sc: storeCtx
    // During a store notify wave, same-store subscribers run in that wave and
    // already see the committed entry. Re-entering them would double-fire.
    const wave = !!sc?.[Symbol.for("jods.ss")]; // wave: store notify snapshot active
    const gen = sc?.[Symbol.for("jods.sg")]; // gen: store notify generation
    for (const sub of [...this.navSubs]) {
      const cs = (sub as any).cs; // cs: computed subscribers
      const tracked = sub as any;
      // Sealing changes nothing, and computeds were told when it was recorded.
      if (sealed && tracked.__m) continue; // __m: markDirty brand
      if (cs && !cs.size) {
        // Nobody listens to this computed. Let go of it, but tell it that its
        // value is old: the next read runs it again, and that adds it here.
        this.navSubs.delete(sub);
        sub();
        continue;
      }
      if (sc?.cbMap?.has(sub) && (pre || (wave && tracked.__gen === gen)))
        continue; // __gen: notify generation
      try {
        // `__fw` bypasses same-wave `__gen` dedupe for readers that have not
        // run yet this wave, including computed-only trackers.
        (tracked.__fw || sub)();
      } catch {
        // Keep history updates moving if a UI subscriber throws.
      }
    }
    // Pre-notify only dirties computeds. Flushing here would run same-store
    // trackers before the store wave and double-fire. travelTo() and clear()
    // still flush because they notify outside a store write.
    if (!pre) flushPendingComputedSubscribers();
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
    if (this.ents.length <= 1 && this.idx <= 0) {
      return;
    }

    if (this.idx >= 0) {
      const currentEntry = this.ents[this.idx];
      this.ents = [currentEntry];
      this.idx = 0;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Cleared all entries except current");
      }
    } else {
      this.ents = [];
      this.idx = -1;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Cleared all entries");
      }
    }

    this.notifyNav();
  }

  /**
   * Remove subscription to store updates
   */
  destroy(): void {
    this.cancelPendingCapture();
    this.unwatchWrites();

    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
      this.rec = null;

      if (process.env.NODE_ENV !== "production" && this.debugEnabled) {
        debug.log("history", "Destroyed");
      }
    }

    this.navSubs.clear();
  }

  private unwatchWrites(): void {
    if (this.sigs && this.setSig) this.sigs.set = this.setSig;
    if (this.pre && this.sigs) {
      for (const sig of this.sigs.values())
        sig?.[0]?.subscribers?.delete(this.pre);
    }
    this.pre = null;
    this.sigs = null;
    this.setSig = null;
    this.open = false;
  }
}
