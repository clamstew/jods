import { afterEach, describe, expect, it } from "vitest";
import { computed, json, store, flush, onUpdate } from "../../../index";
import { batch, beginBatch, commitBatch } from "../../../batch";
import { resetBatchState } from "../../../test/engineTestUtils";
import { history } from "../../../history";
import { assign } from "../../../core/store/engine";

afterEach(resetBatchState);

// #290: a reader that asked which keys an object has, or asked for a key that
// was not there, hears about it when the answer changes.

type Bag = Record<string, any>;

const forIn = (o: object) => {
  const keys: string[] = [];
  for (const k in o) keys.push(k);
  return keys.join();
};

const lists: [string, (o: Bag) => unknown][] = [
  ["Object.keys", (o) => Object.keys(o).join()],
  ["Object.values", (o) => Object.values(o).join()],
  ["spread", (o) => Object.keys({ ...o }).join()],
  ["for...in", forIn],
  ["in", (o) => "w" in o],
  ["Object.hasOwn", (o) => Object.hasOwn(o, "w")],
  ["reading the key", (o) => o.w],
];

const levels: [string, (s: Bag) => Bag][] = [
  ["top level", (s) => s],
  ["nested", (s) => s.o],
  ["deeply nested", (s) => s.o.deep],
];

const make = (): Bag => store({ v: 1, o: { v: 1, deep: { v: 1 } } } as Bag);

/** Readers of `read(at(s))`; each returns [latest value, runs since start]. */
const readers: [string, (read: () => unknown) => () => [unknown, number]][] = [
  [
    "computed",
    (read) => {
      let runs = -1;
      const c = computed(() => (runs++, read()));
      c();
      return () => [c(), runs];
    },
  ],
  [
    "computed of a computed",
    (read) => {
      let runs = -1;
      const inner = computed(read);
      const c = computed(() => (runs++, inner()));
      c();
      return () => [c(), runs];
    },
  ],
  [
    "subscriber of a computed",
    (read) => {
      let runs = -1;
      let seen: unknown;
      const c = computed(read);
      onUpdate(store({ z: 0 }), () => {
        runs++;
        seen = c();
      });
      return () => [seen, runs];
    },
  ],
  [
    "another store's subscriber",
    (read) => {
      let runs = -1;
      let seen: unknown;
      onUpdate(store({ z: 0 }), () => {
        runs++;
        seen = read();
      });
      return () => [seen, runs];
    },
  ],
];

for (const [level, at] of levels)
  for (const [how, read] of lists)
    for (const [who, attach] of readers)
      describe(`${level}, ${how}, ${who}`, () => {
        it("sees a key added, deleted and added again, once each", () => {
          const s = make();
          const check = attach(() => read(at(s)));
          let runs = 0;
          const step = (write: () => void) => {
            write();
            flush();
            expect(check()).toEqual([read(at(s)), ++runs]);
          };
          step(() => (at(s).w = 1));
          flush();
          step(() => delete at(s).w);
          flush();
          step(() => (at(s).w = 2));
          flush();
          expect(check()[1]).toBe(3); // reading again does not run it again
        });

        it("sees a key added in a batch", () => {
          const s = make();
          const check = attach(() => read(at(s)));
          batch(s as any, () => {
            at(s).w = 1;
            at(s).w = 2;
          });
          expect(check()).toEqual([read(at(s)), 1]);
        });
      });

for (const [level, at] of levels)
  describe(`own subscriber, ${level}`, () => {
    for (const [how, read] of lists)
      it(`${how}: runs once per key added or deleted`, () => {
        const s = make();
        let runs = -1;
        let seen: unknown;
        onUpdate(s as any, () => {
          runs++;
          seen = read(at(s));
        });
        at(s).w = 1;
        flush();
        expect([seen, runs]).toEqual([read(at(s)), 1]);
        delete at(s).w;
        flush();
        expect([seen, runs]).toEqual([read(at(s)), 2]);
      });

    it("hears about a new key set to undefined", () => {
      const s = make();
      let keys = "";
      onUpdate(s as any, () => {
        keys = Object.keys(at(s)).join();
      });
      const c = computed(() => "w" in at(s));
      flush();
      expect(c()).toBe(false);
      at(s).w = undefined;
      flush();
      expect(keys.split(",")).toContain("w");
      expect(c()).toBe(true);
      delete at(s).w;
      flush();
      expect(keys.split(",")).not.toContain("w");
      expect(c()).toBe(false);
    });
  });

describe("own subscriber that lists the store's keys", () => {
  it("is not run by writes to keys it did not read", () => {
    const s = make();
    let runs = 0;
    onUpdate(s as any, () => {
      runs++;
      Object.keys(s);
    });
    s.v = 2;
    s.o.v = 2;
    flush();
    expect(runs).toBe(1);
    assign((s as any), { v: 3, w: 1 });
    flush();
    expect(runs).toBe(2);
    batch(s as any, () => {
      s.v = 4;
      s.x = 1;
      delete s.w;
    });
    flush();
    expect(runs).toBe(3);
  });
});

it("a subscriber that reads a key directly and through a computed runs once", () => {
  for (const write of [
    (s: Bag) => (s.w = 1),
    (s: Bag) => delete s.v,
    (s: Bag) => (s.o.w = 1),
    (s: Bag) => delete s.o.v,
    (s: Bag) => s.l.push(1),
    (s: Bag) => assign(s, { w: 1 }),
  ]) {
    const s = store({ v: 1, o: { v: 1 }, l: [] } as Bag) as Bag;
    const read = () => JSON.stringify([{ ...s }, { ...s.o }, s.l.length]);
    const c = computed(read);
    let own = -1;
    let foreign = -1;
    onUpdate(s, () => (own++, read() + c()));
    onUpdate(store({ z: 0 }), () => (foreign++, read() + c()));
    write(s);
    flush();
    expect([own, foreign]).toEqual([1, 1]);
  }
});

describe("whole-store reads in a computed", () => {
  for (const [how, read] of [
    ["json", (s: any) => JSON.stringify(json(s))],
    ["getState", (s: any) => JSON.stringify(json(s))],
    ["toJSON", (s: any) => JSON.stringify(s)],
  ] as const)
    for (const [who, attach] of readers.slice(0, 3))
      it(`${how}, ${who}: sees a top-level key come and go`, () => {
        const s = make();
        const check = attach(() => read(s));
        s.w = 1;
        flush();
        expect(check()).toEqual([read(s), 1]);
        assign((s as any), { x: 1, y: 2 });
        flush();
        expect(check()[0]).toEqual(read(s));
        delete s.w;
        flush();
        expect(check()[0]).toEqual(read(s));
      });
});

describe("missing keys", () => {
  it("a computed that read one is cached", () => {
    const s = make();
    let runs = 0;
    const c = computed(() => (runs++, s.missing));
    c();
    c();
    c();
    expect(runs).toBe(1);
  });

  it("asking for one does not create it", () => {
    const s = make();
    const c = computed(() => [s.missing, "gone" in s]);
    expect(c()).toEqual([undefined, false]);
    expect(Object.keys(s)).toEqual(["v", "o"]);
    expect("missing" in s).toBe(false);
    expect(Object.hasOwn(s, "missing")).toBe(false);
    expect(JSON.stringify(json(s as any))).toBe(JSON.stringify(s));
    s.later = 1;
    s.missing = 2;
    expect(Object.keys(s)).toEqual(["v", "o", "later", "missing"]);
  });

  it("assign reaches readers of a missing key", () => {
    const s = make();
    const c = computed(() => s.missing);
    expect(c()).toBe(undefined);
    assign((s as any), { missing: 3 });
    expect(c()).toBe(3);
  });

  it("a missing key can become a computed", () => {
    const s = make();
    const c = computed(() => s.twice);
    expect(c()).toBe(undefined);
    s.twice = computed(() => s.v * 2);
    expect(c()).toBe(2);
    s.v = 5;
    expect(c()).toBe(10);
  });

  it("with history attached, readers of one key stay on that key", () => {
    const s = make();
    const h = history(s as any);
    let runs = 0;
    const c = computed(() => (runs++, s.missing));
    c();
    s.v = 2;
    c();
    flush();
    expect(runs).toBe(1);
    expect(h.currentIndex).toBe(1);
    h.destroy();
  });
});

it("writes after an unclosed beginBatch() arrive at its commit", () => {
  const s = make();
  const h = history(s as any);
  let seen: unknown;
  onUpdate(s as any, () => {
    seen = s.v;
  });
  batch(s as any, () => {
    beginBatch(s as any);
    s.v = 2;
  });
  expect(seen).toBe(2);
  h.flush();
  s.v = 3;
  expect(seen).toBe(2);
  commitBatch();
  expect(seen).toBe(3);
  expect(h.currentIndex).toBe(2);
  h.undo();
  expect(s.v).toBe(2);
  h.undo();
  expect(s.v).toBe(1);
  s.v = 4;
  expect(seen).toBe(4);
  h.destroy();
});

describe("deleting a nested key", () => {
  it("leaves readers of its siblings alone", () => {
    const s = store({ votes: { a: 1, b: 2 } as Bag });
    let foreign = 0;
    let runs = 0;
    onUpdate(store({ z: 0 }), () => {
      foreign++;
      void s.votes.a;
    });
    const c = computed(() => (runs++, s.votes.a));
    c();
    delete s.votes.b;
    c();
    flush();
    expect([foreign, runs]).toEqual([1, 1]);
  });

  it("of a key that is not there tells nobody", () => {
    const s = make();
    let runs = 0;
    onUpdate(s as any, () => {
      runs++;
      void s.o.v;
    });
    delete s.o.nope;
    flush();
    expect(runs).toBe(1);
  });
});

describe("arrays", () => {
  it("listing indexes follows push, pop, assignment and length", () => {
    const s = store({ l: [1, 2] as number[] });
    const c = computed(() => Object.keys(s.l).join() + (3 in s.l));
    expect(c()).toBe("0,1false");
    s.l.push(3);
    expect(c()).toBe("0,1,2false");
    s.l[3] = 4;
    expect(c()).toBe("0,1,2,3true");
    s.l.length = 1;
    expect(c()).toBe("0false");
    s.l.pop();
    expect(c()).toBe("false");
  });
});
