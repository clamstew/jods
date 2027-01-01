import { afterEach, describe, expect, it } from "vitest";
import { computed, json, store, flush, onUpdate } from "../../../index";
import { batch, beginBatch, commitBatch } from "../../../batch";
import { resetBatchState, printed } from "../../../test/engineTestUtils";
import { history } from "../../../history";
import { assign, storeOf, subscribe } from "../../../core/store/engine";
import { follow } from "../../helpers/follow";

// #291. The rule: every subscriber runs for every write, and each error is printed.

type Bag = Record<string, any>;
const bag = (state: Bag) => store(state) as Bag;

afterEach(resetBatchState);

describe("a subscriber that throws", () => {
  const writes: [string, (s: Bag) => void][] = [
    ["set", (s) => (s.n = 2)],
    ["nested set", (s) => (s.o.n = 2)],
    ["array method", (s) => s.l.push(1)],
    ["index", (s) => (s.l[0] = 1)],
    ["delete", (s) => delete s.n],
    ["new key", (s) => (s.w = 1)],
    ["assign", (s) => assign(s, { n: 2, w: 1 })],
    ["assign with a computed", (s) => assign(s, { w: computed(() => 1) })],
    ["computed setter", (s) => (s.set = 5)],
    ["batch", (s) => batch(s as any, () => void ((s.n = 2), s.l.push(1)))],
    [
      "beginBatch",
      (s) => (beginBatch(s as any), (s.n = 2), s.l.push(1), commitBatch()),
    ],
  ];
  const make = () => {
    const set: any = computed(function (this: Bag) {
      return this?.n;
    });
    set.set = function (this: Bag, v: number) {
      this.n = v;
    };
    return bag({ n: 1, o: { n: 1 }, l: [], set });
  };
  const all = (s: Bag) => JSON.stringify([{ ...s }, { ...s.o }, [...s.l]]);

  // Who throws: a reader of each kind.
  const throwers: [string, (s: Bag, fail: () => void) => void][] = [
    ["own", (s, fail) => onUpdate(s, () => (all(s), fail()))],
    ["own global", (s, fail) => onUpdate(s, () => (json(s), fail()))],
    ["other store's", (s, fail) => onUpdate(bag({ z: 0 }), () => (all(s), fail()))],
    [
      "own, of a computed",
      (s, fail) => {
        const c = computed(() => all(s));
        onUpdate(s, () => (c(), fail()));
      },
    ],
    [
      "other store's, of a computed",
      (s, fail) => {
        const c = computed(() => all(s));
        onUpdate(bag({ z: 0 }), () => (c(), fail()));
      },
    ],
  ];

  for (const [who, attach] of throwers)
    for (const [how, write] of writes)
      it(`${who}: ${how} still reaches everyone, and the error is printed`, () => {
        const s = make();
        json(s as any);
        const seen: Bag = {};
        const c = computed(() => all(s));
        const watch = () => {
          onUpdate(s, () => (seen.own = all(s)));
          follow(s, (state: Bag) => (seen.snapshot = state.n));
          onUpdate(s, () => (seen.computed = c()));
          onUpdate(bag({ z: 0 }), () => (seen.foreign = all(s)));
          onUpdate(bag({ z: 0 }), () => (seen.foreignComputed = c()));
        };
        let on = false;
        watch();
        attach(s, () => {
          if (on) throw new Error("boom");
        });
        watch(); // some before, some after
        on = true;
        expect(printed(() => write(s))).toContain("boom");
        const now = all(s);
        expect(seen).toEqual({
          own: now,
          snapshot: s.n,
          computed: now,
          foreign: now,
          foreignComputed: now,
        });
        expect(json(s as any)).toEqual({ ...s });
      });

  it("both errors are printed", () => {
    const s = bag({ n: 1 });
    for (const name of ["first", "second"])
      onUpdate(s, () => {
        if (s.n > 1) throw new Error(name);
      });
    const said = printed(() => (s.n = 2));
    expect(said).toContain("first");
    expect(said).toContain("second");
  });

  it("the example from the issue", () => {
    const A = bag({ n: 1 });
    const B = bag({ x: 0 });
    let runs = 0;
    onUpdate(A, () => (runs++, json(A)));
    onUpdate(B, () => {
      if (A.n > 1) throw new Error("boom");
    });
    json(A as any);
    expect(printed(() => (A.n = 2))).toContain("boom");
    expect(json(A as any)).toEqual({ n: 2 });
    expect(runs).toBe(2);
  });
});

describe("history", () => {
  it("does not freeze a computed that reads json(store)", () => {
    const s = bag({ n: 1 });
    s.c = computed(() => json(s as any).n);
    flush();
    expect(s.c).toBe(1);
    const h = history(s as any);
    s.n = 100;
    flush();
    expect(s.c).toBe(100);
    s.n = 101;
    flush();
    expect(s.c).toBe(101);
    h.destroy();
  });
});

describe("assign() with a computed", () => {
  it("tells subscribers", () => {
    const s = bag({ n: 2 });
    let own = 0;
    let snapshot: Bag = {};
    let foreign: unknown;
    onUpdate(s, () => (own++, void s.twice));
    follow(s, (state: Bag) => (snapshot = state));
    onUpdate(bag({ z: 0 }), () => (foreign = s.twice));
    assign(s, { twice: computed(() => s.n * 2), x: 1 });
    flush();
    expect([own, snapshot.twice, foreign]).toEqual([2, 4, 4]);
    assign(s, { twice: computed(() => s.n * 3) });
    flush();
    expect([own, snapshot.twice, foreign]).toEqual([3, 6, 6]);
  });
});

describe("batch", () => {
  const readers = (s: Bag, key: string) => {
    const seen: Bag = {};
    onUpdate(s, () => (seen.own = s[key]));
    follow(s, (state: Bag) => (seen.snapshot = state[key]));
    onUpdate(bag({ z: 0 }), () => (seen.foreign = s[key]));
    return seen;
  };
  const each = (v: unknown) => ({ own: v, snapshot: v, foreign: v });

  it("tells readers of a computed that was replaced", () => {
    const s = bag({ n: 2, c: computed(() => 1) });
    const seen = readers(s, "c");
    batch(s as any, () => {
      s.c = computed(() => s.n * 2);
    });
    expect(seen).toEqual(each(4));
  });

  it("tells readers of what a computed's setter wrote", () => {
    const c: any = computed(() => 0);
    const s = bag({ n: 1, c });
    c.set = (v: number) => {
      s.n = v;
      s.fresh = v;
    };
    const seen = readers(s, "n");
    const fresh = readers(s, "fresh");
    batch(s as any, () => {
      s.c = 7;
    });
    expect([seen, fresh]).toEqual([each(7), each(7)]);
  });

  it("a computed's setter that throws does not hide the other writes", () => {
    const c: any = computed(() => 0);
    c.set = () => {
      throw new Error("setter");
    };
    const s = bag({ n: 1, c });
    const seen = readers(s, "n");
    expect(() =>
      batch(s as any, () => {
        s.n = 2;
        s.c = 7;
      })
    ).toThrow("setter");
    expect(seen).toEqual(each(2));
  });

  it("a subscriber that writes during the flush leaves everyone up to date", () => {
    const s = bag({ a: 0, b: 0 });
    const last: Bag = {};
    const watch = (name: string) =>
      onUpdate(s, () => (last[name] = [s.a, s.b]));
    watch("before");
    onUpdate(s, () => {
      if (s.a === 1 && s.b < 5) s.b = 5;
    });
    watch("after");
    follow(s, (state: Bag) => (last.snapshot = [state.a, state.b]));
    batch(s as any, () => {
      s.a = 1;
      s.b = 1;
    });
    flush();
    expect(last).toEqual({ before: [1, 5], after: [1, 5], snapshot: [1, 5] });
  });

  it.each(["before", "after"])("a write during the flush reaches a computed's reader subscribed %s", (when) => {
    const s = bag({ a: 0, c: computed(() => s.a) });
    let seen: unknown;
    const watch = () => onUpdate(s, () => void (seen = s.c));
    const write = () =>
      subscribe(storeOf(s), () => void (s.a = 3), true);
    if (when === "before") watch();
    write();
    if (when === "after") watch();
    batch(s as any, () => {
      s.a = 1;
    });
    flush();
    expect(s.c).toBe(3);
    expect(seen).toBe(3);
  });

  it("a write from another store's subscriber during the flush arrives", () => {
    const s = bag({ a: 0, b: 0, c: computed(() => s.b) });
    const t = bag({ c: computed(() => s.a) });
    let seen: unknown;
    onUpdate(s, () => void (seen = s.c));
    onUpdate(t, () => void (s.b = t.c));
    batch(s as any, () => {
      s.a = 1;
    });
    flush();
    expect(seen).toBe(1);
  });

  it.each([1, 2])("%i commitBatch() inside a nested batch that throws loses no later write", (commits) => {
    const s = bag({ a: 0, b: 0 });
    const seen = readers(s, "b");
    batch(s as any, () => {
      s.a = 1;
      flush();
      try {
        batch(s as any, () => {
          for (let i = 0; i < commits; i++) commitBatch();
          throw new Error("inner");
        });
        flush();
      } catch {}
      s.b = 2;
      flush();
    });
    flush();
    expect(seen).toEqual(each(2));
    s.b = 3;
    flush();
    expect(seen).toEqual(each(3));
  });

  it("json(store) in a computed is right after a batch", () => {
    const s = bag({ n: 1, c: computed(() => json(s as any).n) });
    follow(s, (state: Bag) => void state.c);
    json(s as any);
    batch(s as any, () => {
      s.n = 2;
    });
    flush();
    expect(s.c).toBe(2);
    expect(json(s as any)).toEqual({ n: 2, c: 2 });
  });
});

it("json() keeps -0 next to a nested computed", () => {
  const s = bag({ o: { z: 0, c: computed(() => 1) } });
  json(s as any);
  s.o.z = -0;
  expect(Object.is((json(s as any) as Bag).o.z, -0)).toBe(true);
});

it("a computed value that throws a text, and then returns the same text", () => {
  const s = store({ bad: true });
  const c = computed(() => {
    if (s.bad) throw "oops";
    return "oops";
  });
  const seen: string[] = [];
  onUpdate(s, () => {
    try {
      seen.push("value " + c());
    } catch (e) {
      seen.push("error " + e);
    }
  });
  s.bad = false;
  flush();
  expect(seen).toEqual(["error oops", "value oops"]);
});
