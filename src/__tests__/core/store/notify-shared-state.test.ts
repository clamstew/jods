import { describe, it, expect, vi } from "vitest";
import { batch } from "../../../batch/index";
import { store } from "../../../core/store";
import { follow } from "../../helpers/follow";
import { flush } from "../../../index";

describe("notify subscribers with shared state (#69)", () => {
  it("notifies each subscriber once per write (no double signal + proxy notify)", () => {
    const testStore = store({ count: 0, name: "x" });
    const sub = vi.fn();
    follow(testStore, sub);
    sub.mockClear();

    testStore.count = 1;
    flush();
    expect(sub).toHaveBeenCalledTimes(1);

    testStore.name = "y";
    flush();
    expect(sub).toHaveBeenCalledTimes(2);
  });

  it("skips notification when the value is unchanged", () => {
    const testStore = store({ count: 0 });
    const sub = vi.fn();
    follow(testStore, sub);
    sub.mockClear();

    testStore.count = 0;
    flush();
    expect(sub).not.toHaveBeenCalled();
  });

  it("stops notifying after unsubscribe", () => {
    const testStore = store({ count: 0 });
    const sub = vi.fn();
    const unsub = follow(testStore, sub);
    sub.mockClear();
    unsub();
    testStore.count = 1;
    flush();
    expect(sub).not.toHaveBeenCalled();
  });

  it("delivers one notification for a batched multi-write", () => {
    const testStore = store({ count: 0, name: "a" });
    const sub = vi.fn();
    follow(testStore, sub);
    sub.mockClear();

    batch(testStore, () => {
      testStore.count = 1;
      testStore.name = "b";
      testStore.count = 2;
    });

    flush();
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
    follow(testStore, sub);
    sub.mockClear();

    testStore.todos.push({ id: "2", text: "b" });

    flush();
    expect(sub).toHaveBeenCalledTimes(1);
    expect(sub.mock.calls[0][0].todos).toHaveLength(2);
  });
});
