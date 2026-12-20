import { describe, it, expect, vi } from "vitest";
import { batch } from "../../../batch/index";
import { store } from "../../../core/store";

describe("notify subscribers with shared state (#69)", () => {
  it("notifies with (state, previousState) and keeps contents identical across subscribers", () => {
    const testStore = store({ count: 0, name: "a" });
    const seen: Array<{ state: unknown; prev: unknown }> = [];

    testStore.subscribe((state, prev) => {
      seen.push({ state, prev });
    });
    testStore.subscribe((state, prev) => {
      seen.push({ state, prev });
    });

    seen.length = 0;
    testStore.count = 1;

    expect(seen).toHaveLength(2);
    expect(seen[0].state).toEqual({ count: 1, name: "a" });
    expect(seen[0].prev).toEqual({ count: 0, name: "a" });
    // One shared snapshot per wave — same references for every subscriber.
    expect(seen[0].state).toBe(seen[1].state);
    expect(seen[0].prev).toBe(seen[1].prev);
  });

  it("does not include batch methods on subscriber state args", () => {
    const testStore = store({ count: 0 });
    const sub = vi.fn();
    testStore.subscribe(sub);
    sub.mockClear();

    testStore.count = 2;

    expect(sub).toHaveBeenCalledTimes(1);
    const [state, prev] = sub.mock.calls[0];
    expect(state).not.toHaveProperty("batch");
    expect(state).not.toHaveProperty("beginBatch");
    expect(state).not.toHaveProperty("commitBatch");
    expect(prev).not.toHaveProperty("batch");
  });

  it("notifies each subscriber once per write (no double signal + proxy notify)", () => {
    const testStore = store({ count: 0, name: "x" });
    const sub = vi.fn();
    testStore.subscribe(sub);
    sub.mockClear();

    testStore.count = 1;
    expect(sub).toHaveBeenCalledTimes(1);

    testStore.name = "y";
    expect(sub).toHaveBeenCalledTimes(2);
  });

  it("skips notification when the value is unchanged", () => {
    const testStore = store({ count: 0 });
    const sub = vi.fn();
    testStore.subscribe(sub);
    sub.mockClear();

    testStore.count = 0;
    expect(sub).not.toHaveBeenCalled();
  });

  it("stops notifying after unsubscribe", () => {
    const testStore = store({ count: 0 });
    const sub = vi.fn();
    const unsub = testStore.subscribe(sub);
    sub.mockClear();
    unsub();
    testStore.count = 1;
    expect(sub).not.toHaveBeenCalled();
  });

  it("fan-out: 100 subscribers each receive the same shared state pair once", () => {
    const testStore = store({ count: 0 });
    const states: unknown[] = [];
    const prevs: unknown[] = [];

    for (let i = 0; i < 100; i++) {
      testStore.subscribe((state, prev) => {
        states.push(state);
        prevs.push(prev);
      });
    }

    states.length = 0;
    prevs.length = 0;
    testStore.count = 42;

    expect(states).toHaveLength(100);
    expect(prevs).toHaveLength(100);
    for (let i = 1; i < 100; i++) {
      expect(states[i]).toBe(states[0]);
      expect(prevs[i]).toBe(prevs[0]);
    }
    expect(states[0]).toEqual({ count: 42 });
    expect(prevs[0]).toEqual({ count: 0 });
  });

  it("delivers one notification for a batched multi-write", () => {
    const testStore = store({ count: 0, name: "a" });
    const sub = vi.fn();
    testStore.subscribe(sub);
    sub.mockClear();

    batch(testStore, () => {
      testStore.count = 1;
      testStore.name = "b";
      testStore.count = 2;
    });

    expect(sub).toHaveBeenCalledTimes(1);
    expect(sub).toHaveBeenCalledWith(
      { count: 2, name: "b" },
      expect.objectContaining({ count: 0, name: "a" })
    );
  });

  it("notifies subscribers on nested mutations (array push)", () => {
    const testStore = store({
      todos: [{ id: "1", text: "a" }] as Array<{ id: string; text: string }>,
    });
    const sub = vi.fn();
    testStore.subscribe(sub);
    sub.mockClear();

    testStore.todos.push({ id: "2", text: "b" });

    expect(sub).toHaveBeenCalledTimes(1);
    expect(sub.mock.calls[0][0].todos).toHaveLength(2);
  });
});
