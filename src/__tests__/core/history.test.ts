import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { batch } from "../../batch/index";
import { existsSync } from "fs";
import { resolve } from "path";
import { pathToFileURL } from "url";
import { store } from "../../core/store";
import { history, History } from "../../history";
import { flush, json } from "../../index";

describe("history", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = "development";
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    vi.restoreAllMocks();
  });

  it("should create a history instance", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    flush();
    expect(historyTracker).toBeInstanceOf(History);
    expect(historyTracker.currentIndex).toBe(0);
    expect(historyTracker.canUndo).toBe(false);
  });

  it("records by default even when NODE_ENV is production", () => {
    process.env.NODE_ENV = "production";
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    historyTracker.flush();
    testStore.count = 2;

    flush();
    expect(historyTracker.currentIndex).toBe(2);
    historyTracker.undo();
    flush();
    expect(testStore.count).toBe(1);
  });

  it("stays inactive when active: false is passed", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore, { active: false });

    testStore.count = 1;

    flush();
    expect(historyTracker.canUndo).toBe(false);
    historyTracker.undo();
    flush();
    expect(testStore.count).toBe(1);
  });

  it("should track store changes", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    historyTracker.flush();
    testStore.count = 2;

    flush();
    expect(historyTracker.currentIndex).toBe(2);
    expect(historyTracker.canUndo).toBe(true);
  });

  it("one turn of writes is one step", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    testStore.count = 2;

    flush();
    expect(historyTracker.currentIndex).toBe(1);
    historyTracker.undo();
    flush();
    expect(testStore.count).toBe(0);
  });

  it("should allow time traveling to past states", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    historyTracker.flush();
    testStore.count = 2;

    historyTracker.travelTo(0);
    flush();
    expect(testStore.count).toBe(0);

    historyTracker.redo();
    flush();
    expect(testStore.count).toBe(1);
  });

  it("records a single in-place nested object edit", () => {
    const board = store({
      cards: [{ id: "1", title: "t0" }],
    });
    const h = history(board);

    board.cards[0].title = "t1";

    flush();
    expect(h.currentIndex).toBe(1);

    h.undo();
    flush();
    expect(board.cards[0].title).toBe("t0");
    expect(h.currentIndex).toBe(0);

    h.redo();
    flush();
    expect(board.cards[0].title).toBe("t1");
    expect(h.currentIndex).toBe(1);
  });

  it("records sequential in-place nested edits for undo and redo", () => {
    const board = store({
      cards: [{ id: "1", title: "t0" }],
    });
    const h = history(board);

    board.cards[0].title = "t1";
    h.flush();
    board.cards[0].title = "t2";
    h.flush();
    board.cards[0].title = "t3";

    flush();
    expect(h.currentIndex).toBe(3);

    h.undo();
    flush();
    expect(board.cards[0].title).toBe("t2");
    h.undo();
    flush();
    expect(board.cards[0].title).toBe("t1");
    h.undo();
    flush();
    expect(board.cards[0].title).toBe("t0");

    h.redo();
    flush();
    expect(board.cards[0].title).toBe("t1");
    h.redo();
    flush();
    expect(board.cards[0].title).toBe("t2");
    h.redo();
    flush();
    expect(board.cards[0].title).toBe("t3");
  });

  it("records in-place nested object property writes", () => {
    const s = store({ user: { name: "Ada", visits: 0 } });
    const h = history(s);

    s.user.name = "Grace";
    h.flush();
    s.user.visits = 1;

    h.undo();
    flush();
    expect(json(s)).toEqual({ user: { name: "Grace", visits: 0 } });
    h.undo();
    flush();
    expect(json(s)).toEqual({ user: { name: "Ada", visits: 0 } });
  });

  it("records a single in-place array mutation as its own undo step", () => {
    const s = store({ items: [1, 2] as number[] });
    const h = history(s);

    s.items.push(3);
    flush();
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(json(s)).toEqual({ items: [1, 2] });
    h.redo();
    flush();
    expect(json(s)).toEqual({ items: [1, 2, 3] });
  });

  it("records sequential in-place array mutations", () => {
    const s = store({ items: [1, 2] as number[] });
    const h = history(s);

    s.items.push(3);
    h.flush();
    s.items.splice(0, 1);
    h.undo();
    flush();
    expect(json(s)).toEqual({ items: [1, 2, 3] });
    h.undo();
    flush();
    expect(json(s)).toEqual({ items: [1, 2] });
    h.redo();
    flush();
    expect(json(s)).toEqual({ items: [1, 2, 3] });
    h.redo();
    flush();
    expect(json(s)).toEqual({ items: [2, 3] });

    const popped = store({ items: [1, 2, 3] as number[] });
    const poppedHistory = history(popped);
    popped.items.pop();
    poppedHistory.flush();
    popped.items.pop();
    poppedHistory.undo();
    flush();
    expect(json(popped)).toEqual({ items: [1, 2] });
    poppedHistory.undo();
    flush();
    expect(json(popped)).toEqual({ items: [1, 2, 3] });

    const spliced = store({ items: [1, 2, 3] as number[] });
    const splicedHistory = history(spliced);
    spliced.items.splice(1, 1);
    splicedHistory.flush();
    spliced.items.splice(1, 1);
    splicedHistory.undo();
    flush();
    expect(json(spliced)).toEqual({ items: [1, 3] });

    const shifted = store({ items: [1, 2] as number[] });
    const shiftedHistory = history(shifted);
    shifted.items.unshift(0);
    shiftedHistory.flush();
    shifted.items.shift();
    shiftedHistory.undo();
    flush();
    expect(json(shifted)).toEqual({ items: [0, 1, 2] });

    const roundTrip = store({ items: [1, 2] as number[] });
    const roundTripHistory = history(roundTrip);
    roundTrip.items.push(3);
    roundTripHistory.flush();
    roundTrip.items.pop();
    roundTripHistory.undo();
    flush();
    expect(json(roundTrip)).toEqual({ items: [1, 2, 3] });
  });

  it("records later in-place array mutations including the first", () => {
    const pushed = store({ items: [1] as number[] });
    const pushedHistory = history(pushed);
    pushed.items.push(2);
    pushedHistory.flush();
    pushed.items.push(3);
    pushedHistory.flush();
    pushed.items.push(4);
    flush();
    expect(pushedHistory.currentIndex).toBe(3);
    pushedHistory.undo();
    flush();
    expect(json(pushed)).toEqual({ items: [1, 2, 3] });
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

    flush();
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(json(board)).toEqual({
      cards: [{ id: "1", title: "t0" }],
    });
    h.redo();
    flush();
    expect(json(board)).toEqual({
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
    batchedHistory.undo();
    flush();
    expect(json(batched)).toEqual({ items: [1, 2] });
  });

  it("should allow going backward in history", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    historyTracker.flush();
    testStore.count = 2;

    historyTracker.undo();
    flush();
    expect(testStore.count).toBe(1);
    historyTracker.undo();
    flush();
    expect(testStore.count).toBe(0);
  });

  it("should respect maxEntries option", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore, { maxEntries: 2 });

    testStore.count = 1;
    historyTracker.flush();
    testStore.count = 2;
    historyTracker.flush();
    testStore.count = 3;
    historyTracker.flush();

    flush();
    expect(historyTracker.currentIndex).toBe(2);
    historyTracker.undo();
    flush();
    expect(testStore.count).toBe(2);
    historyTracker.undo();
    flush();
    expect(testStore.count).toBe(1);
    historyTracker.undo();
    flush();
    expect(testStore.count).toBe(1);
  });

  it("should clear history", () => {
    const testStore = store({ count: 0 });
    const historyTracker = history(testStore);

    testStore.count = 1;
    historyTracker.flush();
    testStore.count = 2;

    historyTracker.clear();
    flush();
    expect(historyTracker.currentIndex).toBe(0);
    expect(historyTracker.canUndo).toBe(false);
    expect(testStore.count).toBe(2);
  });

  it("built dist defaults active to true (runtime, not NODE_ENV / minify)", async () => {
    const distIndex = resolve(__dirname, "../../../dist/index.js");
    const distHistory = resolve(__dirname, "../../../dist/history.js");
    if (!existsSync(distIndex) || !existsSync(distHistory)) {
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
    expect(h.canUndo).toBe(false);
    s.count = 1;
    expect(h.canUndo).toBe(true);
    h.undo();
    expect(s.count).toBe(0);
    expect(h.currentIndex).toBe(0);

    const sOff = builtStore({ count: 0 });
    const hOff = builtHistory(sOff, { active: false });
    sOff.count = 1;
    expect(hOff.canUndo).toBe(false);
  });
});
