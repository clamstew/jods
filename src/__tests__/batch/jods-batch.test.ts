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

  it("throws when the old batch(store, fn) call is used", () => {
    const s = store({ count: 0 });
    const fn = vi.fn();
    expect(() => (batch as (store: unknown, fn: () => void) => void)(s, fn)).toThrow(
      TypeError,
    );
    expect(() => (batch as (store: unknown, fn: () => void) => void)(s, fn)).toThrow(
      "batch() takes only a function: use batch(fn)",
    );
    expect(fn).not.toHaveBeenCalled();
    expect(isBatchActive()).toBe(false);
  });

  it("coalesces writes in batch(fn) and returns the callback value", () => {
    const s = store({ count: 0, label: "a" });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    const result = batch(() => {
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

  it("coalesces beginBatch() / commitBatch()", () => {
    const s = store({ n: 0 });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    beginBatch();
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

    batch(() => {
      s.a = 1;
      batch(() => {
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

    batch(() => {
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

    batch(() => {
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
      batch(() => {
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

  it("batches writes across two stores", () => {
    const a = store({ n: 0 }), b = store({ n: 0 });
    const seen: string[] = [];
    onUpdate(a, () => void seen.push("a" + a.n));
    onUpdate(b, () => void seen.push("b" + b.n));
    seen.length = 0;
    batch(() => {
      a.n = 1;
      b.n = 1;
      a.n = 2;
      b.n = 2;
    });
    expect(seen).toEqual(["a2", "b2"]);
  });

  it("commitBatch() inside of batch() ends that batch, and subscribers still hear of the write", () => {
    const s = store({ n: 0 });
    const seen: number[] = [];
    onUpdate(s, () => void seen.push(s.n));
    beginBatch();
    batch(() => {
      s.n = 1;
      commitBatch();
    });
    flush();
    expect(isBatchActive()).toBe(false);
    expect(seen).toEqual([0, 1]);
  });
});
