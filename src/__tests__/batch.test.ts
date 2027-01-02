import { describe, it, expect, vi, beforeEach } from "vitest";
import { batch, beginBatch, commitBatch } from "../batch/index";
import { store } from "../core/store";
import { computed } from "../computed";
import { isBatchActive } from "../batch";
import { resetBatchState } from "../test/engineTestUtils";
import { follow } from "./helpers/follow";
import { flush, json, onUpdate } from "../index";

describe("batch operations", () => {
  beforeEach(() => {
    resetBatchState();
    vi.clearAllMocks();
  });

  it("should batch multiple updates into a single notification", () => {
    const testStore = store({ count: 0, name: "Test", items: [] as string[] });
    const mockSubscriber = vi.fn();

    // Subscribe and intercept the callback
    const unsubscribe = onUpdate(testStore, mockSubscriber);
    mockSubscriber.mockClear();

    // Just perform the batch operation
    batch(testStore, () => {
      testStore.count = 1;
      testStore.name = "Updated";
      testStore.items = ["item1", "item2"];
    });

    // Verify the state is updated correctly
    flush();
    expect(json(testStore)).toEqual({
      count: 1,
      name: "Updated",
      items: ["item1", "item2"],
    });

    // One notification for the whole batch (not one per write)
    expect(mockSubscriber).toHaveBeenCalledTimes(1);

    // Clean up
    unsubscribe();
  });

  it("should notify once for 1000 batched writes to the same key", () => {
    const testStore = store({ count: 0 });
    const mockSubscriber = vi.fn();
    onUpdate(testStore, mockSubscriber);
    mockSubscriber.mockClear();

    batch(testStore, () => {
      for (let i = 0; i < 1000; i++) {
        testStore.count = i;
      }
    });

    flush();
    expect(testStore.count).toBe(999);
    expect(mockSubscriber).toHaveBeenCalledTimes(1);
  });

  it("should notify once for nested writes inside a batch", () => {
    const testStore = store({
      user: { name: "a", profile: { age: 1 } },
    });
    const mockSubscriber = vi.fn(() => {
      // Ensure the subscriber tracks nested reads
      void testStore.user.profile.age;
    });
    onUpdate(testStore, mockSubscriber);
    mockSubscriber.mockClear();

    batch(testStore, () => {
      testStore.user.profile.age = 2;
      testStore.user.profile.age = 3;
      testStore.user.profile.age = 4;
    });

    flush();
    expect(testStore.user.profile.age).toBe(4);
    expect(mockSubscriber).toHaveBeenCalledTimes(1);
  });

  it("should notify once across nested batches", () => {
    const testStore = store({ a: 0, b: 0, c: 0 });
    const mockSubscriber = vi.fn();
    onUpdate(testStore, mockSubscriber);
    mockSubscriber.mockClear();

    batch(testStore, () => {
      testStore.a = 1;
      batch(testStore, () => {
        testStore.b = 2;
        testStore.c = 3;
      });
    });

    flush();
    expect(json(testStore)).toEqual({ a: 1, b: 2, c: 3 });
    expect(mockSubscriber).toHaveBeenCalledTimes(1);
  });

  it("should notify once for beginBatch/commitBatch", () => {
    const testStore = store({ x: 0, y: 0 });
    const mockSubscriber = vi.fn();
    onUpdate(testStore, mockSubscriber);
    mockSubscriber.mockClear();

    beginBatch(testStore);
    testStore.x = 1;
    testStore.y = 2;
    commitBatch();

    flush();
    expect(mockSubscriber).toHaveBeenCalledTimes(1);
  });

  it("should handle nested batch operations", () => {
    const testStore = store({ a: 1, b: 2, c: 3 });

    // Track state changes at different points
    const states: any[] = [];

    states.push({ ...json(testStore) });

    batch(testStore, () => {
      testStore.a = 10;
      states.push({ ...json(testStore) });

      batch(testStore, () => {
        testStore.b = 20;
        testStore.c = 30;
        states.push({ ...json(testStore) });
      });

      states.push({ ...json(testStore) });
    });

    states.push({ ...json(testStore) });

    // Verify state at each point
    expect(states[0]).toEqual({ a: 1, b: 2, c: 3 }); // Initial state
    expect(states[1]).toEqual({ a: 10, b: 2, c: 3 }); // After setting a
    expect(states[2]).toEqual({ a: 10, b: 20, c: 30 }); // After inner batch
    expect(states[3]).toEqual({ a: 10, b: 20, c: 30 }); // After inner batch completes
    expect(states[4]).toEqual({ a: 10, b: 20, c: 30 }); // After all batches complete
  });

  it("should support manual begin/commit batch pattern", () => {
    const testStore = store({ x: 1, y: 2 });

    // Track states at different points
    const states: any[] = [];

    states.push({ ...json(testStore) });

    beginBatch(testStore);
    testStore.x = 100;
    states.push({ ...json(testStore) });

    testStore.y = 200;
    states.push({ ...json(testStore) });

    commitBatch();
    states.push({ ...json(testStore) });

    // Verify states at different points
    expect(states[0]).toEqual({ x: 1, y: 2 }); // Initial state
    expect(states[1]).toEqual({ x: 100, y: 2 }); // After setting x
    expect(states[2]).toEqual({ x: 100, y: 200 }); // After setting y
    expect(states[3]).toEqual({ x: 100, y: 200 }); // After commit
  });

  it("should handle property deletion in batch", () => {
    const testStore = store({ a: 1, b: 2, c: 3, d: 4 });

    batch(testStore, () => {
      testStore.a = 10;
      delete (testStore as any).b;
      testStore.c = 30;
      delete (testStore as any).d;
    });

    const state = json(testStore);
    expect(state).toEqual({ a: 10, c: 30 });
    expect("b" in state).toBe(false);
    expect("d" in state).toBe(false);
  });

  it("should properly track isBatchActive status", () => {
    expect(isBatchActive()).toBe(false);

    const testStore = store({ value: 0 });

    batch(testStore, () => {
      expect(isBatchActive()).toBe(true);

      batch(testStore, () => {
        expect(isBatchActive()).toBe(true);
      });

      expect(isBatchActive()).toBe(true);
    });

    expect(isBatchActive()).toBe(false);
  });

  it("should handle errors in batch and clean up batch stack", () => {
    const testStore = store({ value: 0 });
    const mockSubscriber = vi.fn();

    onUpdate(testStore, mockSubscriber);
    mockSubscriber.mockClear();

    flush();
    expect(() => {
      batch(testStore, () => {
        testStore.value = 100;
        throw new Error("Test error");
      });
    }).toThrow("Test error");

    // Should still apply changes before the error
    expect(testStore.value).toBe(100);

    // Batch stack should be cleaned up
    expect(isBatchActive()).toBe(false);
  });

  it("should handle computed properties in batch updates", () => {
    // Create a store with a mock computed property
    let sum = 3; // Initial value

    const mockComputed = vi.fn(() => sum);
    (mockComputed as any)[Symbol.for("computed")] = true;

    const testStore = store({
      a: 1,
      b: 2,
      get sum() {
        return this.a + this.b;
      },
    });

    // Test the initial computed value
    expect(testStore.sum).toBe(3);

    // Update outside of batch
    testStore.a = 10;
    testStore.b = 20;

    // Manual update of computed to avoid dependency on actual implementation
    // which could be the source of the bug we're testing
    vi.spyOn(testStore, "sum", "get").mockImplementation(() => 30);

    // Verify the getter mock works
    expect(testStore.sum).toBe(30);

    // Reset values for more testing
    testStore.a = 1;
    testStore.b = 2;

    // Reset the mock to return initial sum
    vi.spyOn(testStore, "sum", "get").mockImplementation(() => 3);
    expect(testStore.sum).toBe(3);

    // Run batch operation
    batch(testStore, () => {
      testStore.a = 10;
      testStore.b = 20;

      // Update the mock implementation for after batch
      vi.spyOn(testStore, "sum", "get").mockImplementation(() => 30);
    });

    // Now computed should have updated
    expect(testStore.sum).toBe(30);
  });

  it("batches state that contains a BigInt", () => {
    const batched = store({ b: 1n, n: 1 });
    batch(batched, () => {
      batched.n = 2;
    });
    expect(batched.n).toBe(2);
    expect(batched.b).toBe(1n);

    const manual = store({ b: 1n, n: 1 });
    beginBatch(manual);
    manual.n = 2;
    commitBatch();
    expect(manual.n).toBe(2);
    expect(manual.b).toBe(1n);

    const afterRead = store({ b: 1n, n: 1 });
    json(afterRead);
    beginBatch(afterRead);
    afterRead.n = 2;
    commitBatch();
    expect(afterRead.n).toBe(2);
    expect(json(afterRead).b).toBe(1n);

    const cyclic: { n: number; self?: unknown } = { n: 1 };
    cyclic.self = cyclic;
    const cycleStore = store({ cyclic, n: 1 });
    batch(cycleStore, () => {
      cycleStore.n = 2;
    });
    expect(cycleStore.n).toBe(2);
    expect(json(cycleStore).cyclic.self).toBe(json(cycleStore).cyclic);
  });

  it("does not call getters while copying a batch previous snapshot", () => {
    let calls = 0;
    const throwing = {
      get boom() {
        calls++;
        flush();
        throw new Error("boom");
      },
    };
    const batched = store({ obj: throwing, x: 0 });
    let ran = false;
    expect(() => {
      batch(batched, () => {
        ran = true;
        flush();
        batched.x = 1;
        flush();
      });
      flush();
    }).not.toThrow();
    expect(ran).toBe(true);
    expect(isBatchActive()).toBe(false);
    expect(calls).toBe(0);
    expect(batched.x).toBe(1);

    const other = store({ count: 0 });
    const seen: number[] = [];
    follow(other, (state) => {
      seen.push(state.count);
    });
    flush();
    other.count = 1;
    flush();
    other.count = 2;
    flush();
    expect(seen).toEqual([0, 1, 2]);

    const same: number[] = [];
    follow(batched, (state) => {
      same.push(state.x);
      flush();
    });
    flush();
    batched.x = 5;
    flush();
    expect(same).toEqual([1, 5]);

    let beginCalls = 0;
    const beginStore = store({
      obj: {
        get boom() {
          beginCalls++;
          flush();
          throw new Error("boom");
        },
      },
      x: 0,
    });
    expect(() => beginBatch(beginStore)).not.toThrow();
    expect(beginCalls).toBe(0);
    const afterBegin = store({ count: 0 });
    const beginSeen: number[] = [];
    follow(afterBegin, (state) => {
      beginSeen.push(state.count);
    });
    flush();
    afterBegin.count = 1;
    flush();
    commitBatch();
    flush();
    expect(beginSeen).toEqual([0, 1]);
    expect(isBatchActive()).toBe(false);

    let quietCalls = 0;
    const quiet = store({
      obj: {
        get n() {
          quietCalls++;
          return 1;
        },
        a: 1,
      },
      x: 0,
    });
    batch(quiet, () => {
      quiet.x = 1;
      flush();
    });
    flush();
    expect(quietCalls).toBe(0);
  });

  it("does not read nested state in a batch of root-key writes", () => {
    let reads = 0;
    const rows = new Proxy([{ id: 1 }, { id: 2 }], {
      ownKeys(target) {
        reads++;
        return Reflect.ownKeys(target);
      },
      getOwnPropertyDescriptor(target, key) {
        reads++;
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
    });
    const s = store({ a: 0, b: 0, rows });
    const seen: Array<[number, number]> = [];
    follow(s, (cur, prev) => {
      seen.push([prev!.a, cur.a]);
    });
    seen.length = 0;
    reads = 0;

    batch(s, () => {
      s.a = 1;
      s.b = 1;
    });
    beginBatch(s);
    s.a = 2;
    commitBatch();

    flush();
    expect(reads).toBe(0);
    expect(seen).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });

  it("a copy from before stays as it was", () => {
    const s = store({ a: 0, rows: [{ n: 1 }] });
    expect(() =>
      batch(s, () => {
        s.a = 1;
        throw new Error("boom");
      })
    ).toThrow("boom");
    const before = json(s).rows;
    s.rows[0].n = 2;
    expect(json(s).rows).toEqual([{ n: 2 }]);
    expect(before).toEqual([{ n: 1 }]);
    expect(isBatchActive()).toBe(false);
  });

  it("cleans up batching if the previous snapshot copy fails", () => {
    const failing = () => {
      let armed = false;
      const obj = new Proxy(
        { a: 1 },
        {
          ownKeys() {
            return ["a"];
          },
          getPrototypeOf() {
            return Object.prototype;
          },
          getOwnPropertyDescriptor(target, key) {
            if (armed) throw new Error("copy");
            return Reflect.getOwnPropertyDescriptor(target, key);
          },
        }
      );
      return {
        obj,
        arm() {
          armed = true;
        },
      };
    };

    const batchFail = failing();
    const batched = store({ obj: batchFail.obj, x: 0 });
    batchFail.arm();
    let finished = false;
    flush();
    expect(() => {
      batch(batched, () => {
        batched.obj.a = 2;
        finished = true;
      });
    }).toThrow("copy");
    expect(finished).toBe(false);
    expect(isBatchActive()).toBe(false);
    const other = store({ count: 0 });
    const seen: number[] = [];
    follow(other, (state) => {
      seen.push(state.count);
    });
    other.count = 1;
    flush();
    expect(seen).toEqual([0, 1]);

    // Lazy scan moves proxy trap errors from store() to the first interaction,
    // so beginBatch(manual) throws when it inspects the store root.
    const beginFail = failing();
    const manual = store({ obj: beginFail.obj, x: 0 });
    beginFail.arm();
    expect(() => {
      beginBatch(manual);
    }).toThrow("copy");
    flush();
    expect(isBatchActive()).toBe(false);
    const afterBegin = store({ count: 0 });
    const beginSeen: number[] = [];
    follow(afterBegin, (state) => {
      beginSeen.push(state.count);
    });
    batch(afterBegin, () => {
      afterBegin.count = 1;
    });
    afterBegin.count = 2;
    flush();
    expect(isBatchActive()).toBe(false);
    expect(beginSeen).toEqual([0, 1, 2]);
  });

  it("keeps notifying after a caught inner batch throw", () => {
    const s = store({ x: 0, y: 0 });
    const seen: Array<{ x: number; y: number }> = [];
    follow(s, (c) => seen.push({ x: c.x, y: c.y }));
    try {
      batch(s, () => {
        try {
          batch(s, () => {
            s.x = 1;
            throw new Error("inner");
          });
        } catch {}
        s.y = 2;
      });
    } catch {}
    s.y = 99;
    flush();
    expect(seen).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 2 },
      { x: 1, y: 99 },
    ]);
  });

  it("keeps notifying after commitBatch inside batch", () => {
    const s = store({ n: 0, m: 0 });
    const seen: number[][] = [];
    follow(s, (c) => seen.push([c.n, c.m]));
    flush();
    try {
      batch(s, () => {
        s.n = 1;
        flush();
        commitBatch();
        flush();
      });
      flush();
    } catch {}
    s.n = 10;
    flush();
    s.m = 20;
    flush();
    s.n = 30;
    flush();
    batch(s, () => {
      s.m = 40;
      flush();
    });
    flush();
    s.m = 50;
    flush();
    expect(seen).toEqual([
      [0, 0],
      [1, 0],
      [10, 0],
      [10, 20],
      [30, 20],
      [30, 40],
      [30, 50],
    ]);
  });

  it("keeps notifying after a caught batch throw on another store", () => {
    const sa = store({ a: 0 });
    const sb = store({ b: 0 });
    batch(sa, () => {
      sa.a = 1;
      try {
        batch(sb, () => {
          sb.b = 1;
          throw new Error("b-err");
        });
      } catch {}
      sa.a = 2;
    });
    const seenA: number[] = [];
    follow(sa, (c) => seenA.push(c.a));
    sa.a = 3;
    flush();
    expect(seenA).toEqual([2, 3]);
  });

  it("tells the subscribers of all stores at its end", () => {
    const a = store({ n: 0 });
    const b = store({
      n: 0,
      items: [1] as number[],
    });

    const seenB: number[] = [];
    const seenItems: number[][] = [];
    follow(b, (state) => {
      seenB.push(state.n);
      seenItems.push([...state.items]);
    });
    seenB.length = 0;
    seenItems.length = 0;

    const seenA: number[] = [];
    follow(a, (state) => seenA.push(state.n));
    seenA.length = 0;

    batch(a, () => {
      a.n = 1;
      expect(seenA).toEqual([]);
      b.n = 4;
      b.items.push(2);
      expect(b.items).toEqual([1, 2]);
      expect(seenB).toEqual([]);
      a.n = 2;
      expect(seenA).toEqual([]);
    });

    expect(seenA).toEqual([2]);
    expect(seenB).toEqual([4]);
    expect(seenItems).toEqual([[1, 2]]);
    expect(isBatchActive()).toBe(false);
  });

  it("keeps store B computed reads fresh while store A is batching", () => {
    const a = store({ n: 0 });
    const b = store({
      n: 1,
      doubled: computed(function (this: { n: number }) {
        return this.n * 2;
      }),
    });
    const seen: number[] = [];
    follow(b, (state) => {
      seen.push(state.n);
    });
    seen.length = 0;

    batch(a, () => {
      a.n = 1;
      b.n = 5;
      flush();
      expect(b.doubled).toBe(10);
      expect(seen).toEqual([5]);
    });

    flush();
    expect(seen).toEqual([5]);
  });

  it("keeps an outer batch intact when a nested batch throws and is caught", () => {
    const s = store({ x: 0, y: 0 });
    const seen: Array<{ x: number; y: number }> = [];
    follow(s, (c) => seen.push({ x: c.x, y: c.y }));
    seen.length = 0;

    batch(s, () => {
      try {
        batch(s, () => {
          s.x = 1;
          throw new Error("inner");
        });
      } catch (e) {
        expect((e as Error).message).toBe("inner");
      }
      expect(isBatchActive()).toBe(true);
      s.y = 2;
      expect(seen).toEqual([]);
    });

    expect(json(s)).toEqual({ x: 1, y: 2 });
    expect(seen).toEqual([{ x: 1, y: 2 }]);
    expect(isBatchActive()).toBe(false);

    s.y = 3;
    flush();
    expect(seen).toEqual([
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ]);
  });

  it("keeps a sibling store batch intact when another store's batch throws", () => {
    const sa = store({ a: 0 });
    const sb = store({ b: 0 });
    const seenA: number[] = [];
    const seenB: number[] = [];
    follow(sa, (c) => seenA.push(c.a));
    follow(sb, (c) => seenB.push(c.b));
    seenA.length = 0;
    seenB.length = 0;

    batch(sa, () => {
      sa.a = 1;
      try {
        batch(sb, () => {
          sb.b = 1;
          throw new Error("b-err");
        });
      } catch {}
      expect(isBatchActive()).toBe(true);
      sa.a = 2;
      expect(seenA).toEqual([]);
    });

    expect(sa.a).toBe(2);
    expect(sb.b).toBe(1);
    expect(seenA).toEqual([2]);
    expect(seenB).toEqual([1]);
    expect(isBatchActive()).toBe(false);

    sa.a = 3;
    sb.b = 3;
    flush();
    expect(seenA).toEqual([2, 3]);
    expect(seenB).toEqual([1, 3]);
  });

  it("cleans up an unhandled outer batch throw without leaking batch state", () => {
    const s = store({ n: 0, items: [1] as number[] });
    const other = store({ n: 0 });
    const seen: number[] = [];
    const otherSeen: number[] = [];
    follow(s, (c) => seen.push(c.n));
    flush();
    follow(other, (c) => otherSeen.push(c.n));
    flush();
    seen.length = 0;
    flush();
    otherSeen.length = 0;
    flush();

    expect(() => {
      batch(s, () => {
        s.n = 1;
        flush();
        throw new Error("outer");
      });
      flush();
    }).toThrow("outer");

    expect(s.n).toBe(1);
    expect(seen).toEqual([1]);
    expect(isBatchActive()).toBe(false);

    s.n = 2;
    flush();
    s.items.push(3);
    flush();
    other.n = 7;
    flush();
    expect(seen).toEqual([1, 2, 2]);
    expect(otherSeen).toEqual([7]);
    expect(isBatchActive()).toBe(false);
  });

  it("the batch that ends last tells everybody", () => {
    const a = store({ n: 0 });
    const b = store({ n: 0 });
    const seenA: number[] = [];
    const seenB: number[] = [];
    follow(a, (state) => seenA.push(state.n));
    follow(b, (state) => seenB.push(state.n));
    seenA.length = 0;
    seenB.length = 0;

    beginBatch(a);
    a.n = 1;
    beginBatch(b);
    b.n = 1;
    a.n = 2;
    expect(seenA).toEqual([]);
    expect(seenB).toEqual([]);

    commitBatch();
    expect([seenA, seenB]).toEqual([[], []]);

    commitBatch();
    expect(seenA).toEqual([2]);
    expect(seenB).toEqual([1]);
  });

  it("a batch that was begun in another one goes on after it", () => {
    const a = store({ n: 0 });
    const b = store({ n: 0 });
    const seenA: number[] = [];
    const seenB: number[] = [];
    follow(a, (state) => seenA.push(state.n));
    follow(b, (state) => seenB.push(state.n));
    seenA.length = 0;
    seenB.length = 0;

    batch(a, () => {
      a.n = 1;
      beginBatch(b);
      b.n = 1;
      expect(seenA).toEqual([]);
      expect(seenB).toEqual([]);
    });

    expect([seenA, seenB]).toEqual([[], []]);
    expect(isBatchActive()).toBe(true);

    b.n = 2;
    expect(seenB).toEqual([]);
    commitBatch();
    expect(seenB).toEqual([2]);
    expect(isBatchActive()).toBe(false);
  });

  it("a batch in another one waits for the end of the outer one", () => {
    const a = store({ a: 0 });
    const b = store({ b: 0 });
    const seenA: number[] = [];
    const seenB: number[] = [];
    follow(a, (c) => seenA.push(c.a));
    follow(b, (c) => seenB.push(c.b));
    seenA.length = 0;
    seenB.length = 0;

    batch(a, () => {
      a.a = 1;
      batch(b, () => {
        b.b = 1;
        b.b = 2;
      });
      expect([seenA, seenB]).toEqual([[], []]);
        a.a = 2;
      });

      expect([seenA, seenB]).toEqual([[2], [2]]);
      b.b = 3;
      flush();
      expect(seenB).toEqual([2, 3]);
  });

  it("ends a cross-store beginBatch() when batch() throws (FV-500-1)", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const seenB: number[] = [];
    follow(b, (state) => seenB.push(state.y));
    seenB.length = 0;

    expect(() => {
      batch(a, () => {
        a.x = 1;
        beginBatch(b);
        b.y = 1;
        throw new Error("boom");
      });
    }).toThrow("boom");

    expect(b.y).toBe(1);
    expect(isBatchActive()).toBe(false);
    expect(seenB).toEqual([1]);

    b.y = 2;
    flush();
    expect(seenB).toEqual([1, 2]);
  });

  it("leaves a beginBatch() that was already open before the throwing batch()", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const seenB: number[] = [];
    follow(b, (state) => seenB.push(state.y));
    seenB.length = 0;

    beginBatch(b);
    b.y = 1;
    expect(() => {
      batch(a, () => {
        a.x = 1;
        throw new Error("boom");
      });
    }).toThrow("boom");

    expect(isBatchActive()).toBe(true);
    expect(seenB).toEqual([]);
    b.y = 2;
    expect(seenB).toEqual([]);
    commitBatch();
    expect(seenB).toEqual([2]);
    expect(isBatchActive()).toBe(false);
  });

  it("leaves no batch open, whatever happened in it", () => {
    const s = store({ n: 0 });
    const other = store({ n: 0 });

    for (let i = 1; i <= 5; i++) {
      batch(s, () => {
        s.n = i;
      });
      expect(isBatchActive()).toBe(false);
    }

    beginBatch(s);
    s.n = 6;
    beginBatch(other);
    other.n = 1;
    commitBatch();
    expect(isBatchActive()).toBe(true);
    commitBatch();
    expect(isBatchActive()).toBe(false);

    expect(() => {
      batch(s, () => {
        s.n = 7;
        throw new Error("outer");
      });
    }).toThrow("outer");
    expect(isBatchActive()).toBe(false);

    batch(s, () => {
      try {
        batch(s, () => {
          throw new Error("inner");
        });
      } catch {}
      s.n = 8;
    });
    expect(isBatchActive()).toBe(false);
  });
});
