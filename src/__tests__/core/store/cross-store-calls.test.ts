import { afterEach, describe, expect, it } from "vitest";
import { store } from "../../../index";
import { batch } from "../../../batch";
import { resetBatchState } from "../../../test/engineTestUtils";
import { computed } from "../../../computed";
import { history } from "../../../history";
import { follow } from "../../helpers/follow";

afterEach(resetBatchState);

// A subscriber of one store that reads a computed over another.

const quiet = { skipInitialCall: true };

describe("is called for every change of the computed", () => {
  it("while its own store is being written too", () => {
    const s: any = store({ x: 0, y: 0 });
    const t: any = store({ a: 0 });
    const c = computed(() => t.a * 10);
    const seen: number[] = [];
    s.subscribe(() => void seen.push(c()));
    s.subscribe(() => {
      if (s.x !== 1) return;
      t.a = 1;
      s.y = 1;
      t.a = 2;
    });
    s.x = 1;
    expect(seen).toEqual([0, 10, 20]);
  });

  it.each([
    ["a computed", (t: any) => {
      const s: any = store({ x: 0 });
      const c = computed(() => t.a + t.b);
      return [s, () => c()];
    }],
    ["its own computed key", (t: any) => {
      const s: any = store({ x: 0, sum: computed(() => t.a + t.b) });
      return [s, () => s.sum];
    }],
  ] as const)("when another subscriber answers with a write: %s", (_n, make) => {
    const t: any = store({ a: 0, b: 0 });
    const [s, read] = make(t) as [any, () => number];
    const seen: number[] = [];
    s.subscribe(() => void seen.push(read()));
    s.subscribe(() => {
      const a = t.a;
      if (t.b !== a) t.b = a;
    });
    for (let i = 1; i <= 4; i++) t.a = i;
    expect(seen).toEqual([0, 2, 4, 6, 8]);
  });

  it("when two subscribers write the other store in one delivery", () => {
    const s: any = store({ a: 0, b: 0 });
    const t: any = store({ b: 0 });
    s.sum = computed(() => s.a + s.b);
    const seen: number[] = [];
    s.subscribe(() => {
      const b = t.b;
      if (s.a < b) s.a = b;
    });
    t.subscribe(() => void seen.push(s.sum));
    t.subscribe(() => {
      if (t.getState().b === 5) s.b = 5;
    });
    t.b = 5;
    expect(seen).toEqual([0, 5, 10]);
  });
});

describe("a (state) subscriber keeps being called for its own store", () => {
  it("after it read a computed key of another store", () => {
    const s: any = store({ a: 0, b: 0 });
    const t: any = store({ x: 0 });
    t.total = computed(() => t.x * 2);
    const seen: any[] = [];
    follow(s, (st: any) => void seen.push([st.a, st.b, t.total]), quiet);
    s.a = 1;
    s.b = 1;
    t.x = 1;
    s.a = 2;
    expect(seen).toEqual([[1, 0, 0], [1, 1, 0], [1, 1, 2], [2, 1, 2]]);
  });

  it("after it ran a batch on a store with a computed key", () => {
    const s: any = store({ a: 0 });
    const t: any = store({ x: 0 });
    t.total = computed(() => t.x * 2);
    const seen: number[] = [];
    follow(s, (st: any) => {
      seen.push(st.a);
      batch(t, () => (t.x = st.a));
    }, quiet);
    for (let i = 1; i <= 4; i++) s.a = i;
    expect(seen).toEqual([1, 2, 3, 4]);
  });
});

it("history tells readers of a computed over it once per write", () => {
  const s: any = store({ n: 0 });
  const other: any = store({ x: 0 });
  const h = history(s);
  const index = computed(() => h.currentIndex);
  const own: number[] = [];
  const far: number[] = [];
  s.subscribe(() => void own.push(index()));
  other.subscribe(() => void far.push(index()));
  s.n = 1;
  h.flush();
  s.n = 2;
  h.undo();
  expect(own).toEqual([0, 1, 2, 1]);
  expect(far).toEqual([0, 1, 2, 1]);
});

it.each(["a computed", "its own computed key", "a plain key"])(
  "never hands over the same change twice (reads the other store by %s)",
  (kind) => {
    const s: any = store({ x: 0 });
    const t = store({ a: 0 });
    const outside = computed(() => t.a * 10);
    if (kind === "its own computed key") s.c = computed(() => t.a * 10);
    const read = () =>
      kind === "a computed"
        ? outside()
        : kind === "a plain key"
          ? s.x && t.a * 10
          : s.x && s.c;
    const calls: unknown[] = [];
    follow(s, (state: any, previous: any) =>
      calls.push([previous.x, state.x, read()])
    );
    follow(s, (state: any) => {
        if (state.x === 1 && t.a === 0) t.a = 1;
      },
      { skipInitialCall: true }
    );
    calls.length = 0;
    s.x = 1;
    expect(calls).toEqual([
      [0, 1, 0],
      [1, 1, 10],
    ]);
  }
);
