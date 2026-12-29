import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { store } from "../../core/store";
import { history } from "../../history";
import { flush } from "../../index";

describe("history throttleMs", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("joins a later turn that starts within throttleMs of the last step", async () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    await Promise.resolve();
    s.count = 2;
    await Promise.resolve();
    s.count = 3;
    await Promise.resolve();

    expect(s.count).toBe(3);
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(s.count).toBe(0);
  });

  it("starts a new step after throttleMs", () => {
    const s = store({ count: 0, label: "a" });
    const h = history(s, { throttleMs: 40 });

    s.count = 1;
    h.flush();
    vi.advanceTimersByTime(40);
    s.label = "b";
    h.flush();

    flush();
    expect(h.currentIndex).toBe(2);
    h.undo();
    flush();
    expect(s.label).toBe("a");
    expect(s.count).toBe(1);
  });

  it("skips a step when the turn brings the store back", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 30 });

    s.count = 1;
    s.count = 0;
    h.flush();

    flush();
    expect(h.currentIndex).toBe(0);
    expect(s.count).toBe(0);
  });

  it("records immediately when throttleMs is 0", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 0 });

    s.count = 1;
    h.flush();
    s.count = 2;

    flush();
    expect(h.currentIndex).toBe(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("records immediately when throttleMs is omitted", () => {
    const s = store({ count: 0 });
    const h = history(s);

    s.count = 1;
    h.flush();
    s.count = 2;

    flush();
    expect(h.currentIndex).toBe(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("records immediately for negative and non-finite throttleMs", () => {
    for (const throttleMs of [-10, Number.NaN, Number.POSITIVE_INFINITY]) {
      const s = store({ count: 0 });
      const h = history(s, { throttleMs });

      s.count = 1;
      h.flush();
      s.count = 2;

      flush();
      expect(h.currentIndex).toBe(2);
      h.destroy();
    }
    flush();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("undoes and redoes a coalesced burst with an accurate restored state", async () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    await Promise.resolve();
    s.count = 2;
    await Promise.resolve();
    s.count = 3;
    await Promise.resolve();

    h.undo();
    flush();
    expect(s.count).toBe(0);
    expect(h.currentIndex).toBe(0);

    h.redo();
    flush();
    expect(s.count).toBe(3);
    expect(h.currentIndex).toBe(1);
  });

  it("flushes a pending burst before undo so the mutation can be reversed", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 80 });

    s.count = 1;
    s.count = 4;

    h.undo();
    flush();
    expect(s.count).toBe(0);
    expect(h.currentIndex).toBe(0);
    expect(h.canRedo).toBe(true);

    h.redo();
    flush();
    expect(s.count).toBe(4);
  });

  it("flushes a pending mutation before redo and drops the stale future", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    h.flush();
    vi.advanceTimersByTime(50);
    s.count = 2;
    h.flush();

    h.undo();
    flush();
    expect(s.count).toBe(1);

    s.count = 7;
    h.redo();
    flush();
    expect(s.count).toBe(7);
    expect(h.canRedo).toBe(false);
  });

  it("flushes a pending burst before travelTo", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 60 });

    s.count = 1;
    h.flush();
    vi.advanceTimersByTime(60);
    s.count = 2;
    s.count = 5;

    h.travelTo(0);
    flush();
    expect(s.count).toBe(0);
    expect(h.currentIndex).toBe(0);

    h.travelTo(2);
    flush();
    expect(s.count).toBe(5);
  });

  it("clears and keeps the live state", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    s.count = 8;
    h.clear();

    flush();
    expect(h.currentIndex).toBe(0);
    expect(s.count).toBe(8);
    expect(h.canUndo).toBe(false);
  });

  it("destroy() stops recording", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    s.count = 2;
    h.destroy();

    s.count = 3;
    flush();
    expect(s.count).toBe(3);
    h.undo();
    flush();
    expect(s.count).toBe(0);
  });

  it("records separate bursts that are at least throttleMs apart", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 25 });

    s.count = 1;
    s.count = 2;
    h.flush();
    vi.advanceTimersByTime(25);
    s.count = 3;
    s.count = 4;
    h.flush();

    flush();
    expect(h.currentIndex).toBe(2);
    h.undo();
    flush();
    expect(s.count).toBe(2);
    h.undo();
    flush();
    expect(s.count).toBe(0);
  });

  it("does not record when active is false even with throttleMs set", () => {
    const s = store({ count: 0 });
    const h = history(s, { active: false, throttleMs: 50 });

    s.count = 1;
    s.count = 2;

    flush();
    expect(h.canUndo).toBe(false);
    expect(s.count).toBe(2);
  });
});
