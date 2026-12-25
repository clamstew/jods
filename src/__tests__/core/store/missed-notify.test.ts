import { afterEach, describe, expect, it } from "vitest";
import { computed, json, store } from "../../../index";
import { batch, beginBatch, commitBatch } from "../../../batch";
import { resetBatchState } from "../../../test/engineTestUtils";
import { history } from "../../../history";

// #291. The rule: every subscriber runs for every write, and the first error
// is thrown after that.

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
    ["setState", (s) => s.setState({ n: 2, w: 1 })],
    ["setState with a computed", (s) => s.setState({ w: computed(() => 1) })],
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
    ["own", (s, fail) => s.subscribe(() => (all(s), fail()))],
    ["own global", (s, fail) => s.subscribe(() => (s.getState(), fail()))],
    ["other store's", (s, fail) => bag({ z: 0 }).subscribe(() => (all(s), fail()))],
    [
      "own, of a computed",
      (s, fail) => {
        const c = computed(() => all(s));
        s.subscribe(() => (c(), fail()));
      },
    ],
    [
      "other store's, of a computed",
      (s, fail) => {
        const c = computed(() => all(s));
        bag({ z: 0 }).subscribe(() => (c(), fail()));
      },
    ],
  ];

  for (const [who, attach] of throwers)
    for (const [how, write] of writes)
      it(`${who}: ${how} still reaches everyone, then throws`, () => {
        const s = make();
        json(s as any);
        const seen: Bag = {};
        const c = computed(() => all(s));
        const watch = () => {
          s.subscribe(() => (seen.own = all(s)));
          s.subscribe((state: Bag) => (seen.snapshot = state.n));
          s.subscribe(() => (seen.computed = c()));
          bag({ z: 0 }).subscribe(() => (seen.foreign = all(s)));
          bag({ z: 0 }).subscribe(() => (seen.foreignComputed = c()));
        };
        let on = false;
        watch();
        attach(s, () => {
          if (on) throw new Error("boom");
        });
        watch(); // some before, some after
        on = true;
        expect(() => write(s)).toThrow("boom");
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

  it("the first of two errors is the one thrown", () => {
    const s = bag({ n: 1 });
    for (const name of ["first", "second"])
      s.subscribe(() => {
        if (s.n > 1) throw new Error(name);
      });
    expect(() => (s.n = 2)).toThrow("first");
  });

  it("the example from the issue", () => {
    const A = bag({ n: 1 });
    const B = bag({ x: 0 });
    let runs = 0;
    A.subscribe(() => (runs++, A.getState()));
    B.subscribe(() => {
      if (A.n > 1) throw new Error("boom");
    });
    json(A as any);
    expect(() => (A.n = 2)).toThrow("boom");
    expect(json(A as any)).toEqual({ n: 2 });
    expect(runs).toBe(2);
  });
});

describe("history", () => {
  it("does not freeze a computed that reads json(store)", () => {
    const s = bag({ n: 1 });
    s.c = computed(() => json(s as any).n);
    expect(s.c).toBe(1);
    const h = history(s as any);
    s.n = 100;
    expect(s.c).toBe(100);
    s.n = 101;
    expect(s.c).toBe(101);
    h.destroy();
  });
});

describe("setState with a computed", () => {
  it("reports the key and tells subscribers", () => {
    const s = bag({ n: 2 });
    let own = 0;
    let snapshot: Bag = {};
    let foreign: unknown;
    s.subscribe(() => (own++, void s.twice));
    s.subscribe((state: Bag) => (snapshot = state));
    bag({ z: 0 }).subscribe(() => (foreign = s.twice));
    const result = s.setState({ twice: computed(() => s.n * 2), x: 1 });
    expect([...result.changedKeys].sort()).toEqual(["twice", "x"]);
    expect([own, snapshot.twice, foreign]).toEqual([2, 4, 4]);
    s.setState({ twice: computed(() => s.n * 3) });
    expect([own, snapshot.twice, foreign]).toEqual([3, 6, 6]);
  });
});

describe("batch", () => {
  const readers = (s: Bag, key: string) => {
    const seen: Bag = {};
    s.subscribe(() => (seen.own = s[key]));
    s.subscribe((state: Bag) => (seen.snapshot = state[key]));
    bag({ z: 0 }).subscribe(() => (seen.foreign = s[key]));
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
      s.subscribe(() => (last[name] = [s.a, s.b]));
    watch("before");
    s.subscribe(() => {
      if (s.a === 1 && s.b < 5) s.b = 5;
    });
    watch("after");
    s.subscribe((state: Bag) => (last.snapshot = [state.a, state.b]));
    batch(s as any, () => {
      s.a = 1;
      s.b = 1;
    });
    expect(last).toEqual({ before: [1, 5], after: [1, 5], snapshot: [1, 5] });
  });

  it.each(["before", "after"])("a write during the flush reaches a computed's reader subscribed %s", (when) => {
    const s = bag({ a: 0, c: computed(() => s.a) });
    let seen: unknown;
    const watch = () => s.subscribe(() => void (seen = s.c));
    const write = () =>
      s.subscribe(() => void (s.a = 3), { skipInitialCall: true });
    if (when === "before") watch();
    write();
    if (when === "after") watch();
    batch(s as any, () => {
      s.a = 1;
    });
    expect(s.c).toBe(3);
    expect(seen).toBe(3);
  });

  it("a write from another store's subscriber during the flush arrives", () => {
    const s = bag({ a: 0, b: 0, c: computed(() => s.b) });
    const t = bag({ c: computed(() => s.a) });
    let seen: unknown;
    s.subscribe(() => void (seen = s.c));
    t.subscribe(() => void (s.b = t.c));
    batch(s as any, () => {
      s.a = 1;
    });
    expect(seen).toBe(1);
  });

  it.each([1, 2])("%i commitBatch() inside a nested batch that throws loses no later write", (commits) => {
    const s = bag({ a: 0, b: 0 });
    const seen = readers(s, "b");
    batch(s as any, () => {
      s.a = 1;
      try {
        batch(s as any, () => {
          for (let i = 0; i < commits; i++) commitBatch();
          throw new Error("inner");
        });
      } catch {}
      s.b = 2;
    });
    expect(seen).toEqual(each(2));
    s.b = 3;
    expect(seen).toEqual(each(3));
  });

  it("json(store) in a computed is right after a batch", () => {
    const s = bag({ n: 1, c: computed(() => json(s as any).n) });
    s.subscribe((state: Bag) => void state.c);
    json(s as any);
    batch(s as any, () => {
      s.n = 2;
    });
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
  s.subscribe(() => {
    try {
      seen.push("value " + c());
    } catch (e) {
      seen.push("error " + e);
    }
  });
  s.bad = false;
  expect(seen).toEqual(["error oops", "value oops"]);
});
