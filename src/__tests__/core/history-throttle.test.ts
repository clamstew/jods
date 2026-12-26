import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { store } from "../../core/store";
import { history } from "../../history";
import { diff } from "../../diff";

const changed = (steps: { state: any }[], i: number): any => diff(steps[i - 1].state, steps[i].state);

describe("history throttleMs", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const states = (h: { getEntries: () => { state: { count: number } }[] }) =>
    h.getEntries().map((entry) => entry.state.count);

  it("coalesces a rapid burst into one trailing entry", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    s.count = 2;
    s.count = 3;

    expect(states(h)).toEqual([0]);
    expect(h.getCurrentIndex()).toBe(0);

    vi.advanceTimersByTime(50);

    expect(states(h)).toEqual([0, 3]);
    expect(h.getCurrentIndex()).toBe(1);
    expect(changed(h.getEntries(), 1)?.count).toEqual({ __old: 0, __new: 3 });
  });

  it("flushes the trailing state when the throttle window elapses", () => {
    const s = store({ count: 0, label: "a" });
    const h = history(s, { throttleMs: 40 });

    s.count = 1;
    s.label = "b";
    s.count = 9;

    vi.advanceTimersByTime(39);
    expect(h.getEntries()).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(h.getEntries().map((entry) => entry.state)).toEqual([
      { count: 0, label: "a" },
      { count: 9, label: "b" },
    ]);
    expect(changed(h.getEntries(), 1)).toMatchObject({
      count: { __old: 0, __new: 9 },
      label: { __old: "a", __new: "b" },
    });
  });

  it("skips a trailing entry when state reverts to the last recorded snapshot", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 30 });

    s.count = 1;
    s.count = 2;
    s.count = 0;

    vi.advanceTimersByTime(30);

    expect(states(h)).toEqual([0]);
    expect(h.getCurrentIndex()).toBe(0);
    expect(s.count).toBe(0);
  });

  it("records immediately when throttleMs is 0", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 0 });

    s.count = 1;
    s.count = 2;

    expect(states(h)).toEqual([0, 1, 2]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("records immediately when throttleMs is omitted", () => {
    const s = store({ count: 0 });
    const h = history(s);

    s.count = 1;
    s.count = 2;

    expect(states(h)).toEqual([0, 1, 2]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("records immediately for negative and non-finite throttleMs", () => {
    for (const throttleMs of [-10, Number.NaN, Number.POSITIVE_INFINITY]) {
      const s = store({ count: 0 });
      const h = history(s, { throttleMs });

      s.count = 1;
      s.count = 2;

      expect(states(h)).toEqual([0, 1, 2]);
      h.destroy();
    }
    expect(vi.getTimerCount()).toBe(0);
  });

  it("undoes and redoes a coalesced burst with an accurate restored state", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    s.count = 2;
    s.count = 3;
    vi.advanceTimersByTime(50);

    h.undo();
    expect(s.count).toBe(0);
    expect(h.getCurrentIndex()).toBe(0);

    vi.advanceTimersByTime(10);
    h.redo();
    expect(s.count).toBe(3);
    expect(h.getCurrentIndex()).toBe(1);
    expect(changed(h.getEntries(), 1)?.count).toEqual({ __old: 0, __new: 3 });
  });

  it("flushes a pending burst before undo so the mutation can be reversed", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 80 });

    s.count = 1;
    s.count = 4;

    expect(states(h)).toEqual([0]);

    h.undo();
    expect(s.count).toBe(0);
    expect(states(h)).toEqual([0, 4]);
    expect(h.getCurrentIndex()).toBe(0);
    expect(changed(h.getEntries(), 1)?.count).toEqual({ __old: 0, __new: 4 });

    vi.advanceTimersByTime(80);
    expect(s.count).toBe(0);
    expect(states(h)).toEqual([0, 4]);

    vi.advanceTimersByTime(10);
    h.redo();
    expect(s.count).toBe(4);
  });

  it("flushes a pending mutation before redo and drops the stale future", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    vi.advanceTimersByTime(50);
    s.count = 2;
    vi.advanceTimersByTime(50);

    h.undo();
    expect(s.count).toBe(1);
    vi.advanceTimersByTime(10);

    s.count = 7;
    expect(states(h)).toEqual([0, 1, 2]);

    h.redo();
    expect(s.count).toBe(7);
    expect(states(h)).toEqual([0, 1, 7]);
    expect(h.getCurrentIndex()).toBe(2);
    expect(changed(h.getEntries(), 2)?.count).toEqual({ __old: 1, __new: 7 });

    vi.advanceTimersByTime(50);
    expect(s.count).toBe(7);
    expect(states(h)).toEqual([0, 1, 7]);
  });

  it("flushes a pending burst before travelTo", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 60 });

    s.count = 1;
    vi.advanceTimersByTime(60);
    s.count = 2;
    s.count = 5;

    h.travelTo(0);
    expect(s.count).toBe(0);
    expect(states(h)).toEqual([0, 1, 5]);
    expect(h.getCurrentIndex()).toBe(0);

    vi.advanceTimersByTime(60);
    expect(s.count).toBe(0);
    expect(states(h)).toEqual([0, 1, 5]);

    vi.advanceTimersByTime(10);
    h.travelTo(2);
    expect(s.count).toBe(5);
  });

  it("clears a pending timer and keeps the live state as the only entry", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    s.count = 8;
    h.clear();

    expect(states(h)).toEqual([8]);
    expect(h.getCurrentIndex()).toBe(0);
    expect(s.count).toBe(8);

    vi.advanceTimersByTime(50);
    expect(states(h)).toEqual([8]);
    expect(h.getEntries()).toHaveLength(1);
  });

  it("cancels a pending timer on destroy and never writes later", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 50 });

    s.count = 1;
    s.count = 2;
    h.destroy();

    expect(states(h)).toEqual([0]);
    expect(() => {
      vi.advanceTimersByTime(100);
    }).not.toThrow();
    expect(states(h)).toEqual([0]);
    expect(s.count).toBe(2);

    s.count = 3;
    vi.advanceTimersByTime(50);
    expect(states(h)).toEqual([0]);
  });

  it("records separate bursts that are at least throttleMs apart", () => {
    const s = store({ count: 0 });
    const h = history(s, { throttleMs: 25 });

    s.count = 1;
    s.count = 2;
    vi.advanceTimersByTime(25);
    expect(states(h)).toEqual([0, 2]);

    s.count = 3;
    s.count = 4;
    expect(states(h)).toEqual([0, 2]);
    vi.advanceTimersByTime(25);

    expect(states(h)).toEqual([0, 2, 4]);
    expect(changed(h.getEntries(), 1)?.count).toEqual({ __old: 0, __new: 2 });
    expect(changed(h.getEntries(), 2)?.count).toEqual({ __old: 2, __new: 4 });
  });

  it("does not record when active is false even with throttleMs set", () => {
    const s = store({ count: 0 });
    const h = history(s, { active: false, throttleMs: 50 });

    s.count = 1;
    s.count = 2;
    vi.advanceTimersByTime(50);

    expect(h.getEntries()).toHaveLength(0);
    expect(s.count).toBe(2);
  });
});
