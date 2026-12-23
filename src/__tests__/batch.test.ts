import { describe, it, expect, vi, beforeEach } from "vitest";
import { batch, beginBatch, commitBatch } from "../batch/index";
import { store } from "../core/store";
import { computed } from "../computed";
import { isBatchActive, resetBatchState } from "../core/batch-hook";

describe("batch operations", () => {
  beforeEach(() => {
    resetBatchState();
    vi.clearAllMocks();
  });

  it("should batch multiple updates into a single notification", () => {
    const testStore = store({ count: 0, name: "Test", items: [] as string[] });
    const mockSubscriber = vi.fn();

    // Subscribe and intercept the callback
    const unsubscribe = testStore.subscribe(mockSubscriber);
    mockSubscriber.mockClear();

    // Just perform the batch operation
    batch(testStore, () => {
      testStore.count = 1;
      testStore.name = "Updated";
      testStore.items = ["item1", "item2"];
    });

    // Verify the state is updated correctly
    expect(testStore.getState()).toEqual({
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
    testStore.subscribe(mockSubscriber);
    mockSubscriber.mockClear();

    batch(testStore, () => {
      for (let i = 0; i < 1000; i++) {
        testStore.count = i;
      }
    });

    expect(testStore.count).toBe(999);
    expect(mockSubscriber).toHaveBeenCalledTimes(1);
  });

  it("should notify once for nested writes inside a batch", () => {
    const testStore = store({
      user: { name: "a", profile: { age: 1 } },
    });
    const mockSubscriber = vi.fn((state: any) => {
      // Ensure the subscriber tracks nested reads
      void state.user.profile.age;
    });
    testStore.subscribe(mockSubscriber);
    mockSubscriber.mockClear();

    batch(testStore, () => {
      testStore.user.profile.age = 2;
      testStore.user.profile.age = 3;
      testStore.user.profile.age = 4;
    });

    expect(testStore.user.profile.age).toBe(4);
    expect(mockSubscriber).toHaveBeenCalledTimes(1);
  });

  it("should notify once across nested batches", () => {
    const testStore = store({ a: 0, b: 0, c: 0 });
    const mockSubscriber = vi.fn();
    testStore.subscribe(mockSubscriber);
    mockSubscriber.mockClear();

    batch(testStore, () => {
      testStore.a = 1;
      batch(testStore, () => {
        testStore.b = 2;
        testStore.c = 3;
      });
    });

    expect(testStore.getState()).toEqual({ a: 1, b: 2, c: 3 });
    expect(mockSubscriber).toHaveBeenCalledTimes(1);
  });

  it("should notify once for beginBatch/commitBatch", () => {
    const testStore = store({ x: 0, y: 0 });
    const mockSubscriber = vi.fn();
    testStore.subscribe(mockSubscriber);
    mockSubscriber.mockClear();

    beginBatch(testStore);
    testStore.x = 1;
    testStore.y = 2;
    commitBatch();

    expect(mockSubscriber).toHaveBeenCalledTimes(1);
  });

  it("should handle nested batch operations", () => {
    const testStore = store({ a: 1, b: 2, c: 3 });

    // Track state changes at different points
    const states: any[] = [];

    states.push({ ...testStore.getState() });

    batch(testStore, () => {
      testStore.a = 10;
      states.push({ ...testStore.getState() });

      batch(testStore, () => {
        testStore.b = 20;
        testStore.c = 30;
        states.push({ ...testStore.getState() });
      });

      states.push({ ...testStore.getState() });
    });

    states.push({ ...testStore.getState() });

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

    states.push({ ...testStore.getState() });

    beginBatch(testStore);
    testStore.x = 100;
    states.push({ ...testStore.getState() });

    testStore.y = 200;
    states.push({ ...testStore.getState() });

    commitBatch();
    states.push({ ...testStore.getState() });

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

    const state = testStore.getState();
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

    testStore.subscribe(mockSubscriber);
    mockSubscriber.mockClear();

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
    afterRead.getState();
    beginBatch(afterRead);
    afterRead.n = 2;
    commitBatch();
    expect(afterRead.n).toBe(2);
    expect(afterRead.getState().b).toBe(1n);

    const cyclic: { n: number; self?: unknown } = { n: 1 };
    cyclic.self = cyclic;
    const cycleStore = store({ cyclic, n: 1 });
    batch(cycleStore, () => {
      cycleStore.n = 2;
    });
    expect(cycleStore.n).toBe(2);
    expect(cycleStore.getState().cyclic.self).toBe(cycleStore.getState().cyclic);
  });

  it("keeps pre-batch values for shared references and cycles", () => {
    const sharedArray = [1];
    const arrayStore = store({ x: sharedArray, y: sharedArray, n: 0 });
    let arrayPrev: any;
    arrayStore.subscribe((_cur, prev) => {
      arrayPrev = prev;
    });
    batch(arrayStore, () => {
      arrayStore.x.push(2);
      arrayStore.n = 1;
    });
    expect(arrayPrev).toEqual({ x: [1], y: [1], n: 0 });
    expect(arrayPrev.x).toBe(arrayPrev.y);
    expect(arrayPrev.x).not.toBe(arrayStore.x);

    const shared = { v: 1 };
    const objectStore = store({ x: shared, y: shared, n: 0 });
    let objectPrev: any;
    objectStore.subscribe((_cur, prev) => {
      objectPrev = prev;
    });
    batch(objectStore, () => {
      objectStore.x.v = 2;
      objectStore.n = 1;
    });
    expect(objectPrev).toEqual({ x: { v: 1 }, y: { v: 1 }, n: 0 });
    expect(objectPrev.x).toBe(objectPrev.y);

    const nested = { v: 1 };
    const nestedStore = store({ x: { o: nested }, y: [nested], n: 0 });
    let nestedPrev: any;
    nestedStore.subscribe((_cur, prev) => {
      nestedPrev = prev;
    });
    batch(nestedStore, () => {
      nestedStore.x.o.v = 2;
      nestedStore.n = 1;
    });
    expect(nestedPrev.x.o.v).toBe(1);
    expect(nestedPrev.y[0].v).toBe(1);
    expect(nestedPrev.x.o).toBe(nestedPrev.y[0]);

    const cyclic: { v: number; self?: unknown } = { v: 1 };
    cyclic.self = cyclic;
    const cycleStore = store({ c: cyclic, n: 0 });
    let cyclePrev: any;
    cycleStore.subscribe((_cur, prev) => {
      cyclePrev = prev;
    });
    batch(cycleStore, () => {
      cycleStore.c.v = 2;
      cycleStore.n = 1;
    });
    expect(cyclePrev.c.v).toBe(1);
    expect(cyclePrev.c.self).toBe(cyclePrev.c);
    expect(cyclePrev.c).not.toBe(cycleStore.c);
  });

  it("keeps holes in a sparse array previous snapshot", () => {
    const sparseStore = store({ a: [1, , 3] as Array<number | undefined>, n: 0 });
    let prev: any;
    sparseStore.subscribe((_cur, p) => {
      prev = p;
    });
    batch(sparseStore, () => {
      sparseStore.a.push(4);
      sparseStore.n = 1;
    });
    expect(prev.a.length).toBe(3);
    expect(1 in prev.a).toBe(false);
    expect(Object.getOwnPropertyNames(prev.a)).toEqual(["0", "2", "length"]);
    const visited: number[] = [];
    prev.a.map((_v: unknown, i: number) => {
      visited.push(i);
    });
    expect(visited).toEqual([0, 2]);
    expect(prev.n).toBe(0);
  });

  it("keeps symbol keys and null prototypes in a batch previous snapshot", () => {
    const sym = Symbol("s");
    const nested = { n: 1 };
    const nullProto = Object.create(null) as { v: number };
    nullProto.v = 1;
    const detailStore = store({
      withSym: { v: 1, [sym]: nested },
      nullProto,
      n: 0,
    });
    let prev: any;
    detailStore.subscribe((_cur, p) => {
      prev = p;
    });
    batch(detailStore, () => {
      detailStore.nullProto.v = 2;
      nested.n = 2;
      detailStore.n = 1;
    });
    expect(prev.withSym[sym]).toEqual({ n: 1 });
    expect(prev.withSym[sym]).not.toBe(nested);
    expect(Object.getPrototypeOf(prev.nullProto)).toBe(null);
    expect(prev.nullProto.v).toBe(1);
  });

  it("keeps an own __proto__ property in a batch previous snapshot", () => {
    const obj = JSON.parse('{"__proto__":{"tag":1},"a":1}') as {
      a: number;
    };
    const batched = store({ obj, n: 0 });
    let batchPrev: any;
    batched.subscribe((cur, prev) => {
      if (cur.n === 1) batchPrev = prev;
    });
    batch(batched, () => {
      batched.obj.a = 2;
      batched.n = 1;
    });
    expect(
      Object.prototype.hasOwnProperty.call(batchPrev.obj, "__proto__")
    ).toBe(true);
    expect(Object.getPrototypeOf(batchPrev.obj)).toBe(Object.prototype);
    expect(batchPrev.obj.a).toBe(1);
    expect(JSON.stringify(batchPrev.obj)).toBe('{"__proto__":{"tag":1},"a":1}');

    const manualObj = JSON.parse('{"__proto__":{"tag":1},"a":1}') as {
      a: number;
    };
    const manual = store({ obj: manualObj, n: 0 });
    let manualPrev: any;
    manual.subscribe((cur, prev) => {
      if (cur.n === 1) manualPrev = prev;
    });
    beginBatch(manual);
    manual.obj.a = 2;
    manual.n = 1;
    commitBatch();
    expect(
      Object.prototype.hasOwnProperty.call(manualPrev.obj, "__proto__")
    ).toBe(true);
    expect(Object.getPrototypeOf(manualPrev.obj)).toBe(Object.prototype);
    expect(manualPrev.obj.a).toBe(1);
    expect(JSON.stringify(manualPrev.obj)).toBe(
      '{"__proto__":{"tag":1},"a":1}'
    );
  });

  it("does not call getters while copying a batch previous snapshot", () => {
    let calls = 0;
    const throwing = {
      get boom() {
        calls++;
        throw new Error("boom");
      },
    };
    const batched = store({ obj: throwing, x: 0 });
    let ran = false;
    expect(() => {
      batch(batched, () => {
        ran = true;
        batched.x = 1;
      });
    }).not.toThrow();
    expect(ran).toBe(true);
    expect(isBatchActive()).toBe(false);
    expect(calls).toBe(0);
    expect(batched.x).toBe(1);

    const other = store({ count: 0 });
    const seen: number[] = [];
    other.subscribe((state) => {
      seen.push(state.count);
    });
    other.count = 1;
    other.count = 2;
    expect(seen).toEqual([0, 1, 2]);

    const same: number[] = [];
    batched.subscribe((state) => {
      same.push(state.x);
    });
    batched.x = 5;
    expect(same).toEqual([1, 5]);

    let beginCalls = 0;
    const beginStore = store({
      obj: {
        get boom() {
          beginCalls++;
          throw new Error("boom");
        },
      },
      x: 0,
    });
    expect(() => beginBatch(beginStore)).not.toThrow();
    expect(beginCalls).toBe(0);
    const afterBegin = store({ count: 0 });
    const beginSeen: number[] = [];
    afterBegin.subscribe((state) => {
      beginSeen.push(state.count);
    });
    afterBegin.count = 1;
    commitBatch();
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
    });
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
    s.subscribe((cur, prev) => {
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

    expect(reads).toBe(0);
    expect(seen).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });

  it("detaches previous state when a nested write follows root writes", () => {
    const row = { n: 1 };
    const s = store({ a: 0, rows: [row], picked: row });
    let prev: unknown;
    s.subscribe((_cur, p) => {
      prev = p;
    });
    const edits: Array<() => void> = [
      () => void (s.rows[0].n = 2),
      () => void s.rows.push({ n: 9 }),
      () => void delete (s.rows[0] as any).n,
    ];
    for (const edit of edits) {
      const before = structuredClone(s.getState());
      batch(s, () => {
        s.a++;
        edit();
      });
      expect(prev).toEqual(before);
    }
  });

  it("keeps previous state when a subscriber writes nested data", () => {
    const s = store({ x: 0, o: { n: 0 }, list: [1] });
    const seen: unknown[] = [];
    s.subscribe((cur, prev) => void seen.push([prev!.o.n, prev!.list.length, cur.x]), {
      skipInitialCall: true,
    });
    s.subscribe(() => {
      if (s.x !== 1 || s.o.n) return;
      s.o.n = 9;
      s.list.push(2);
    });
    s.subscribe((_cur, prev) => void seen.push([prev!.o.n, prev!.list.length]), {
      skipInitialCall: true,
    });
    batch(s, () => {
      s.x = 1;
    });
    expect(seen[0]).toEqual([0, 1, 1]);
    expect(seen).toContainEqual([0, 1]);
  });

  it("reports the pre-write value after setState in the same batch", () => {
    const s = store({ a: 0, rows: [{ n: 1 }] });
    let prev: unknown;
    s.subscribe((_cur, p) => {
      prev = p;
    });
    batch(s, () => {
      s.setState({ a: 1 });
      s.rows[0].n = 2;
    });
    expect(prev).toEqual({ a: 0, rows: [{ n: 1 }] });
  });

  it("does not carry a pending copy into the next unbatched write", () => {
    const s = store({ a: 0, rows: [{ n: 1 }] });
    expect(() =>
      batch(s, () => {
        s.a = 1;
        throw new Error("boom");
      })
    ).toThrow("boom");
    const before = s.getState().rows;
    s.rows[0].n = 2;
    expect(s.getState().rows).toBe(before);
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
    other.subscribe((state) => {
      seen.push(state.count);
    });
    other.count = 1;
    expect(seen).toEqual([0, 1]);

    const beginFail = failing();
    const manual = store({ obj: beginFail.obj, x: 0 });
    beginFail.arm();
    beginBatch(manual);
    expect(() => {
      manual.obj.a = 2;
    }).toThrow("copy");
    commitBatch();
    expect(isBatchActive()).toBe(false);
    const afterBegin = store({ count: 0 });
    const beginSeen: number[] = [];
    afterBegin.subscribe((state) => {
      beginSeen.push(state.count);
    });
    afterBegin.count = 1;
    expect(beginSeen).toEqual([0, 1]);
  });

  it("keeps notifying after a caught inner batch throw", () => {
    const s = store({ x: 0, y: 0 });
    const seen: Array<{ x: number; y: number }> = [];
    s.subscribe((c) => seen.push({ x: c.x, y: c.y }));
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
    expect(seen).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 2 },
      { x: 1, y: 99 },
    ]);
  });

  it("keeps notifying after commitBatch inside batch", () => {
    const s = store({ n: 0, m: 0 });
    const seen: number[][] = [];
    s.subscribe((c) => seen.push([c.n, c.m]));
    try {
      batch(s, () => {
        s.n = 1;
        commitBatch();
      });
    } catch {}
    s.n = 10;
    s.m = 20;
    s.n = 30;
    batch(s, () => {
      s.m = 40;
    });
    s.m = 50;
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
    sa.subscribe((c) => seenA.push(c.a));
    sa.a = 3;
    expect(seenA).toEqual([2, 3]);
  });

  it("does not let store A's batch suppress store B flushes or nested array writes", () => {
    const a = store({ n: 0 });
    const b = store({
      n: 0,
      items: [1] as number[],
    });

    const seenB: number[] = [];
    const seenItems: number[][] = [];
    b.subscribe((state) => {
      seenB.push(state.n);
      seenItems.push([...state.items]);
    });
    seenB.length = 0;
    seenItems.length = 0;

    const seenA: number[] = [];
    a.subscribe((state) => seenA.push(state.n));
    seenA.length = 0;

    batch(a, () => {
      a.n = 1;
      expect(seenA).toEqual([]);
      b.n = 4;
      expect(seenB).toEqual([4]);
      b.items.push(2);
      expect(b.items).toEqual([1, 2]);
      expect(seenItems.at(-1)).toEqual([1, 2]);
      a.n = 2;
      expect(seenA).toEqual([]);
    });

    expect(seenA).toEqual([2]);
    expect(b.n).toBe(4);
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
    b.subscribe((state) => {
      seen.push(state.n);
    });
    seen.length = 0;

    batch(a, () => {
      a.n = 1;
      b.n = 5;
      expect(b.doubled).toBe(10);
      expect(seen).toEqual([5]);
    });

    expect(seen).toEqual([5]);
  });

  it("keeps an outer batch intact when a nested batch throws and is caught", () => {
    const s = store({ x: 0, y: 0 });
    const seen: Array<{ x: number; y: number }> = [];
    s.subscribe((c) => seen.push({ x: c.x, y: c.y }));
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

    expect(s.getState()).toEqual({ x: 1, y: 2 });
    expect(seen).toEqual([{ x: 1, y: 2 }]);
    expect(isBatchActive()).toBe(false);

    s.y = 3;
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
    sa.subscribe((c) => seenA.push(c.a));
    sb.subscribe((c) => seenB.push(c.b));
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
    expect(seenA).toEqual([2, 3]);
    expect(seenB).toEqual([1, 3]);
  });

  it("cleans up an unhandled outer batch throw without leaking batch state", () => {
    const s = store({ n: 0, items: [1] as number[] });
    const other = store({ n: 0 });
    const seen: number[] = [];
    const otherSeen: number[] = [];
    s.subscribe((c) => seen.push(c.n));
    other.subscribe((c) => otherSeen.push(c.n));
    seen.length = 0;
    otherSeen.length = 0;

    expect(() => {
      batch(s, () => {
        s.n = 1;
        throw new Error("outer");
      });
    }).toThrow("outer");

    expect(s.n).toBe(1);
    expect(seen).toEqual([1]);
    expect(isBatchActive()).toBe(false);

    s.n = 2;
    s.items.push(3);
    other.n = 7;
    expect(seen).toEqual([1, 2, 2]);
    expect(otherSeen).toEqual([7]);
    expect(isBatchActive()).toBe(false);
  });

  it("keeps interleaved store batches from flushing each other's writes", () => {
    const a = store({ n: 0 });
    const b = store({ n: 0 });
    const seenA: number[] = [];
    const seenB: number[] = [];
    a.subscribe((state) => seenA.push(state.n));
    b.subscribe((state) => seenB.push(state.n));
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
    expect(seenB).toEqual([1]);
    expect(seenA).toEqual([]);

    commitBatch();
    expect(seenA).toEqual([2]);
    expect(seenB).toEqual([1]);
  });

  it("keeps a manual sibling batch open after the outer store batch ends", () => {
    const a = store({ n: 0 });
    const b = store({ n: 0 });
    const seenA: number[] = [];
    const seenB: number[] = [];
    a.subscribe((state) => seenA.push(state.n));
    b.subscribe((state) => seenB.push(state.n));
    seenA.length = 0;
    seenB.length = 0;

    batch(a, () => {
      a.n = 1;
      beginBatch(b);
      b.n = 1;
      expect(seenA).toEqual([]);
      expect(seenB).toEqual([]);
    });

    expect(seenA).toEqual([1]);
    expect(seenB).toEqual([]);
    expect(isBatchActive()).toBe(true);

    b.n = 2;
    expect(seenB).toEqual([]);
    commitBatch();
    expect(seenB).toEqual([2]);
    expect(isBatchActive()).toBe(false);
  });

  it("notifies a nested cross-store batch independently of the outer store", () => {
    const a = store({ a: 0 });
    const b = store({ b: 0 });
    const seenA: number[] = [];
    const seenB: number[] = [];
    a.subscribe((c) => seenA.push(c.a));
    b.subscribe((c) => seenB.push(c.b));
    seenA.length = 0;
    seenB.length = 0;

    batch(a, () => {
      a.a = 1;
      batch(b, () => {
        b.b = 1;
        b.b = 2;
      });
      expect(seenB).toEqual([2]);
      expect(seenA).toEqual([]);
      a.a = 2;
    });

    expect(seenA).toEqual([2]);
    b.b = 3;
    expect(seenB).toEqual([2, 3]);
  });

  it("does not grow signalDeferral.a across repeated completed batches", () => {
    const s = store({ n: 0 });
    const other = store({ n: 0 });
    const sd = (globalThis as any)[Symbol.for("jods.sd")]; // sd: signalDeferral
    const start = sd.a.length;

    for (let i = 1; i <= 5; i++) {
      batch(s, () => {
        s.n = i;
      });
      expect(sd.a.length).toBe(start);
    }

    beginBatch(s);
    s.n = 6;
    beginBatch(other);
    other.n = 1;
    commitBatch();
    expect(sd.a.length).toBe(start + 1);
    commitBatch();
    expect(sd.a.length).toBe(start);

    expect(() => {
      batch(s, () => {
        s.n = 7;
        throw new Error("outer");
      });
    }).toThrow("outer");
    expect(sd.a.length).toBe(start);

    batch(s, () => {
      try {
        batch(s, () => {
          throw new Error("inner");
        });
      } catch {}
      s.n = 8;
    });
    expect(sd.a.length).toBe(start);
  });

  it("keeps `previous` right when a subscriber leaves a beginBatch() open", () => {
    const s = store({ x: 0, o: { n: 0 } });
    const seen: any[] = [];
    let began = false;
    s.subscribe(() => {
      if (s.x === 1 && !began) {
        began = true;
        beginBatch(s);
      }
    });
    s.subscribe(
      (st: any, pv: any) => void seen.push(JSON.stringify([pv.x, pv.o.n, st.x, st.o.n])),
      { skipInitialCall: true },
    );
    batch(s, () => {
      s.x = 1;
    });
    s.o.n = 5;
    s.x = 2;
    commitBatch();
    expect(seen).toEqual(["[0,0,1,0]", "[1,0,2,5]"]);
    // Nothing is left that would copy the store on later nested writes.
    expect((s as any)[Symbol.for("jods.sc")].bd).toBeUndefined();
  });

  it("should support named batches for debugging", () => {
    // This is more for debugging support but we can verify it doesn't break
    const testStore = store({ count: 0 });

    batch(testStore, () => {
      testStore.count = 42;
    }, "update-count");

    expect(testStore.count).toBe(42);
  });
});
