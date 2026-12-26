import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { batch } from "../../batch/index";
import { existsSync } from "fs";
import { resolve } from "path";
import { pathToFileURL } from "url";
import { store } from "../../core/store";
import { history, History } from "../../history";
import { diff } from "../../diff";

const changed = (steps: { state: any }[], i: number): any => diff(steps[i - 1].state, steps[i].state);

describe("history", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    // Mock process.env.NODE_ENV to "development" for testing
    process.env.NODE_ENV = "development";
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    vi.restoreAllMocks();
  });

  it("should create a history instance", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    expect(historyTracker).toBeInstanceOf(History);
    expect(historyTracker.getEntries().length).toBe(1); // Initial state entry
    expect(historyTracker.getCurrentIndex()).toBe(0);
  });

  it("records by default even when NODE_ENV is production", () => {
    process.env.NODE_ENV = "production";
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    expect(historyTracker.getEntries().length).toBe(3);
    historyTracker.undo();
    expect(testStore.count).toBe(1);
  });

  it("stays inactive when active: false is passed", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore, { active: false });

    testStore.count = 1;

    expect(historyTracker.getEntries().length).toBe(0);
    historyTracker.undo();
    expect(testStore.count).toBe(1);
  });

  it("should track store changes", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    expect(historyTracker.getEntries().length).toBe(3); // Initial + 2 changes
    expect(historyTracker.getCurrentIndex()).toBe(2);
  });

  it("should allow time traveling to past states", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    // Travel to initial state
    historyTracker.travelTo(0);
    expect(testStore.count).toBe(0);

    // Travel forward
    historyTracker.redo();
    expect(testStore.count).toBe(1);
  });

  it("records a single in-place nested object edit", () => {
    const board = store({
      cards: [{ id: "1", title: "t0" }],
    });
    const h = history(board);

    board.cards[0].title = "t1";

    expect(h.getCurrentIndex()).toBe(1);
    expect(h.getEntries().map((entry) => entry.state)).toEqual([
      { cards: [{ id: "1", title: "t0" }] },
      { cards: [{ id: "1", title: "t1" }] },
    ]);

    h.undo();
    expect(board.cards[0].title).toBe("t0");
    expect(h.getCurrentIndex()).toBe(0);

    h.redo();
    expect(board.cards[0].title).toBe("t1");
    expect(h.getCurrentIndex()).toBe(1);
  });

  it("records sequential in-place nested edits for undo and redo", () => {
    const board = store({
      cards: [{ id: "1", title: "t0" }],
    });
    const h = history(board);

    board.cards[0].title = "t1";
    board.cards[0].title = "t2";
    board.cards[0].title = "t3";

    expect(h.getCurrentIndex()).toBe(3);
    expect(h.getEntries().map((entry) => entry.state.cards[0].title)).toEqual([
      "t0",
      "t1",
      "t2",
      "t3",
    ]);

    h.undo();
    expect(board.cards[0].title).toBe("t2");
    h.undo();
    expect(board.cards[0].title).toBe("t1");
    h.undo();
    expect(board.cards[0].title).toBe("t0");

    h.redo();
    expect(board.cards[0].title).toBe("t1");
    h.redo();
    expect(board.cards[0].title).toBe("t2");
    h.redo();
    expect(board.cards[0].title).toBe("t3");
  });

  it("records in-place nested object property writes", () => {
    const s = store({ user: { name: "Ada", visits: 0 } });
    const h = history(s);

    s.user.name = "Grace";
    s.user.visits = 1;

    expect(h.getEntries().map((entry) => entry.state)).toEqual([
      { user: { name: "Ada", visits: 0 } },
      { user: { name: "Grace", visits: 0 } },
      { user: { name: "Grace", visits: 1 } },
    ]);
    h.undo();
    expect(s.getState()).toEqual({ user: { name: "Grace", visits: 0 } });
    h.undo();
    expect(s.getState()).toEqual({ user: { name: "Ada", visits: 0 } });
  });

  it("records a single in-place array mutation as its own undo step", () => {
    const s = store({ items: [1, 2] as number[] });
    const h = history(s);

    s.items.push(3);
    expect(h.getCurrentIndex()).toBe(1);
    expect(h.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2] },
      { items: [1, 2, 3] },
    ]);
    h.undo();
    expect(s.getState()).toEqual({ items: [1, 2] });
    h.redo();
    expect(s.getState()).toEqual({ items: [1, 2, 3] });
  });

  it("records sequential in-place array mutations", () => {
    const s = store({ items: [1, 2] as number[] });
    const h = history(s);

    s.items.push(3);
    s.items.splice(0, 1);
    expect(h.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2] },
      { items: [1, 2, 3] },
      { items: [2, 3] },
    ]);
    h.undo();
    expect(s.getState()).toEqual({ items: [1, 2, 3] });
    h.undo();
    expect(s.getState()).toEqual({ items: [1, 2] });
    h.redo();
    expect(s.getState()).toEqual({ items: [1, 2, 3] });
    h.redo();
    expect(s.getState()).toEqual({ items: [2, 3] });

    const popped = store({ items: [1, 2, 3] as number[] });
    const poppedHistory = history(popped);
    popped.items.pop();
    popped.items.pop();
    expect(poppedHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2, 3] },
      { items: [1, 2] },
      { items: [1] },
    ]);
    poppedHistory.undo();
    expect(popped.getState()).toEqual({ items: [1, 2] });
    poppedHistory.undo();
    expect(popped.getState()).toEqual({ items: [1, 2, 3] });

    const spliced = store({ items: [1, 2, 3] as number[] });
    const splicedHistory = history(spliced);
    spliced.items.splice(1, 1);
    spliced.items.splice(1, 1);
    expect(splicedHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2, 3] },
      { items: [1, 3] },
      { items: [1] },
    ]);
    splicedHistory.undo();
    expect(spliced.getState()).toEqual({ items: [1, 3] });

    const shifted = store({ items: [1, 2] as number[] });
    const shiftedHistory = history(shifted);
    shifted.items.unshift(0);
    shifted.items.shift();
    expect(shiftedHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2] },
      { items: [0, 1, 2] },
      { items: [1, 2] },
    ]);

    const roundTrip = store({ items: [1, 2] as number[] });
    const roundTripHistory = history(roundTrip);
    roundTrip.items.push(3);
    roundTrip.items.pop();
    expect(roundTripHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2] },
      { items: [1, 2, 3] },
      { items: [1, 2] },
    ]);
    roundTripHistory.undo();
    expect(roundTrip.getState()).toEqual({ items: [1, 2, 3] });
  });

  it("records later in-place array mutations including the first", () => {
    const pushed = store({ items: [1] as number[] });
    const pushedHistory = history(pushed);
    pushed.items.push(2);
    pushed.items.push(3);
    pushed.items.push(4);
    expect(pushedHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1] },
      { items: [1, 2] },
      { items: [1, 2, 3] },
      { items: [1, 2, 3, 4] },
    ]);
    pushedHistory.undo();
    expect(pushed.getState()).toEqual({ items: [1, 2, 3] });

    const pushedFive = store({ items: [1] as number[] });
    const pushedFiveHistory = history(pushedFive);
    pushedFive.items.push(2);
    pushedFive.items.push(3);
    pushedFive.items.push(4);
    pushedFive.items.push(5);
    pushedFive.items.push(6);
    expect(pushedFiveHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1] },
      { items: [1, 2] },
      { items: [1, 2, 3] },
      { items: [1, 2, 3, 4] },
      { items: [1, 2, 3, 4, 5] },
      { items: [1, 2, 3, 4, 5, 6] },
    ]);
    pushedFiveHistory.undo();
    expect(pushedFive.getState()).toEqual({ items: [1, 2, 3, 4, 5] });

    const popped = store({ items: [1, 2, 3, 4, 5, 6] as number[] });
    const poppedHistory = history(popped);
    popped.items.pop();
    popped.items.pop();
    popped.items.pop();
    popped.items.pop();
    expect(poppedHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2, 3, 4, 5, 6] },
      { items: [1, 2, 3, 4, 5] },
      { items: [1, 2, 3, 4] },
      { items: [1, 2, 3] },
      { items: [1, 2] },
    ]);
    poppedHistory.undo();
    expect(popped.getState()).toEqual({ items: [1, 2, 3] });

    const spliced = store({ items: [1, 2, 3, 4, 5, 6] as number[] });
    const splicedHistory = history(spliced);
    spliced.items.splice(0, 1);
    spliced.items.splice(0, 1);
    spliced.items.splice(0, 1);
    expect(splicedHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2, 3, 4, 5, 6] },
      { items: [2, 3, 4, 5, 6] },
      { items: [3, 4, 5, 6] },
      { items: [4, 5, 6] },
    ]);
    splicedHistory.undo();
    expect(spliced.getState()).toEqual({ items: [3, 4, 5, 6] });
  });

  it("groups in-place nested and array mutations inside batch()", () => {
    const board = store({
      cards: [{ id: "1", title: "t0" }],
    });
    const h = history(board);

    batch(board, () => {
      board.cards[0].title = "t1";
      board.cards.push({ id: "2", title: "t2" });
    });

    expect(h.getCurrentIndex()).toBe(1);
    expect(h.getEntries().map((entry) => entry.state)).toEqual([
      { cards: [{ id: "1", title: "t0" }] },
      {
        cards: [
          { id: "1", title: "t1" },
          { id: "2", title: "t2" },
        ],
      },
    ]);
    h.undo();
    expect(board.getState()).toEqual({
      cards: [{ id: "1", title: "t0" }],
    });
    h.redo();
    expect(board.getState()).toEqual({
      cards: [
        { id: "1", title: "t1" },
        { id: "2", title: "t2" },
      ],
    });

    const batched = store({ items: [1, 2] as number[] });
    const batchedHistory = history(batched);
    batch(batched, () => {
      batched.items.push(3);
      batched.items.push(3);
    });
    expect(batchedHistory.getEntries().map((entry) => entry.state)).toEqual([
      { items: [1, 2] },
      { items: [1, 2, 3, 3] },
    ]);
    batchedHistory.undo();
    expect(batched.getState()).toEqual({ items: [1, 2] });
  });

  it("should allow going backward in history", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    historyTracker.undo();
    expect(testStore.count).toBe(1);
    historyTracker.undo();
    expect(testStore.count).toBe(0);
  });

  it("should respect maxEntries option", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore, { maxEntries: 2 });

    testStore.count = 1;
    testStore.count = 2; // This should push out the initial state

    expect(historyTracker.getEntries().length).toBe(2);
    expect(historyTracker.getCurrentIndex()).toBe(1);
    expect(historyTracker.getEntries()[0].state.count).toBe(1);
    expect(historyTracker.getEntries()[1].state.count).toBe(2);
  });

  it("should clear history", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    historyTracker.clear();
    expect(historyTracker.getEntries().length).toBe(1);
    expect(historyTracker.getCurrentIndex()).toBe(0);
  });

  it("should create diff objects with state changes", () => {
    const testStore = store({ count: 0, name: "test" });
    const historyTracker = history(testStore);

    testStore.count = 1;

    const entries = historyTracker.getEntries();
    expect(changed(entries, 1)).toBeDefined();
    // The diff should show that count changed from 0 to 1
    expect(changed(entries, 1)?.count).toBeDefined();
  });

  it("built dist defaults active to true (runtime, not NODE_ENV / minify)", async () => {
    // Source-level NODE_ENV was replaced with "production" in published
    // builds, which silently disabled history. Assert the built chunks'
    // runtime behavior so esbuild minify (`!0`, mangled names) cannot break
    // a fragile text regex on dist/history.js.
    const distIndex = resolve(__dirname, "../../../dist/index.js");
    const distHistory = resolve(__dirname, "../../../dist/history.js");
    if (!existsSync(distIndex) || !existsSync(distHistory)) {
      // Local `vitest` without a prior `pnpm build` — skip rather than fail.
      return;
    }

    const { store: builtStore } = await import(
      pathToFileURL(distIndex).href
    );
    const { history: builtHistory } = await import(
      pathToFileURL(distHistory).href
    );

    const s = builtStore({ count: 0 });
    const h = builtHistory(s);
    expect(h.getEntries().length).toBe(1);
    s.count = 1;
    expect(h.getEntries().length).toBe(2);
    h.undo();
    expect(s.count).toBe(0);
    expect(h.getCurrentIndex()).toBe(0);

    const sOff = builtStore({ count: 0 });
    const hOff = builtHistory(sOff, { active: false });
    sOff.count = 1;
    expect(hOff.getEntries().length).toBe(0);
  });
});
