import { describe, it, expect, vi, beforeEach } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import {
  batch,
  beginBatch,
  commitBatch,
  isBatchActive,
} from "../../batch";
import { resetBatchState } from "../../test/engineTestUtils";
import { stream } from "../../stream";
import { follow } from "../helpers/follow";
import { flush, json, onUpdate } from "../../index";

describe("jods/batch", () => {
  beforeEach(() => {
    resetBatchState();
    vi.clearAllMocks();
  });

  it("coalesces writes in batch(store, fn) and returns the callback value", () => {
    const s = store({ count: 0, label: "a" });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    const result = batch(s, () => {
      s.count = 1;
      s.label = "b";
      return "done";
    });

    flush();
    expect(result).toBe("done");
    expect(s.count).toBe(1);
    expect(s.label).toBe("b");
    expect(sub).toHaveBeenCalledTimes(1);
    expect(isBatchActive()).toBe(false);
  });

  it("coalesces beginBatch(store) / commitBatch()", () => {
    const s = store({ n: 0 });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    beginBatch(s);
    expect(isBatchActive()).toBe(true);
    s.n = 1;
    s.n = 2;
    expect(sub).not.toHaveBeenCalled();
    commitBatch();

    expect(s.n).toBe(2);
    expect(sub).toHaveBeenCalledTimes(1);
    expect(isBatchActive()).toBe(false);
  });

  it("merges nested batches into one notification", () => {
    const s = store({ a: 0, b: 0 });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    batch(s, () => {
      s.a = 1;
      batch(s, () => {
        s.b = 2;
      });
      s.a = 3;
    });

    flush();
    expect(json(s)).toEqual({ a: 3, b: 2 });
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("keeps computed reads fresh mid-batch", () => {
    const s = store({ count: 1, doubled: 0 as number });
    s.doubled = computed(() => s.count * 2) as any;

    batch(s, () => {
      s.count = 4;
      expect(s.doubled).toBe(8);
    });

    expect(s.doubled).toBe(8);
  });

  it("notifies a second store written inside another store's batch", () => {
    const a = store({ a: 0 });
    const b = store({ b: 0 });
    const seenB: number[] = [];
    follow(b, (state) => seenB.push(state.b));
    seenB.length = 0;

    batch(a, () => {
      a.a = 1;
      b.b = 2;
    });

    flush();
    expect(b.b).toBe(2);
    expect(seenB).toContain(2);
  });

  it("cleans up after a throw and rethrows", () => {
    const s = store({ value: 0 });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    flush();
    expect(() => {
      batch(s, () => {
        s.value = 9;
        throw new Error("batch-fail");
      });
    }).toThrow("batch-fail");

    expect(s.value).toBe(9);
    expect(isBatchActive()).toBe(false);

    s.value = 10;
    flush();
    expect(sub).toHaveBeenCalled();
  });

  it("lets stream coalesce a throttled flush through jods/batch", async () => {
    const s = store({ items: [] as string[] });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    const listeners = new Map<string, Set<(event: any) => void>>();
    const source = {
      addEventListener(name: string, handler: (event: any) => void) {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name)!.add(handler);
      },
      removeEventListener(name: string, handler: (event: any) => void) {
        listeners.get(name)?.delete(handler);
      },
      emit(data: string) {
        for (const handler of listeners.get("message") ?? []) {
          handler({ data });
        }
      },
    };

    const stop = stream(source, s, {
      into: "items",
      throttle: 20,
      transform: (event) => event.data,
    });

    source.emit("a");
    source.emit("b");
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(s.items).toEqual(["a", "b"]);
    expect(sub).toHaveBeenCalledTimes(1);
    expect(isBatchActive()).toBe(false);
    stop();
  });

  it.each([
    ["a plain object", { n: 0 }],
    ["a primitive", 1],
    ["null", null],
    ["undefined", undefined],
    ["a nested proxy", store({ nested: { n: 0 } }).nested],
  ])("batch() throws TypeError for %s", (_label, value) => {
    expect(() => batch(value as any, () => {})).toThrow(TypeError);
    expect(() => batch(value as any, () => {})).toThrow(
      /batch expects a jods store root/
    );
  });

  it.each([
    ["a plain object", { n: 0 }],
    ["a primitive", 1],
    ["null", null],
    ["undefined", undefined],
    ["a nested proxy", store({ nested: { n: 0 } }).nested],
  ])("beginBatch() throws TypeError for %s", (_label, value) => {
    expect(() => beginBatch(value as any)).toThrow(TypeError);
    expect(() => beginBatch(value as any)).toThrow(
      /batch expects a jods store root/
    );
  });

  it("commitBatch() inside of batch() ends that batch, and subscribers still hear of the write", () => {
    const s = store({ n: 0 });
    const seen: number[] = [];
    onUpdate(s, () => void seen.push(s.n));
    beginBatch(s);
    batch(s, () => {
      s.n = 1;
      commitBatch();
    });
    flush();
    expect(isBatchActive()).toBe(false);
    expect(seen).toEqual([0, 1]);
  });
});
