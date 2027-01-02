import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { debug } from "../../../utils/debug";
import { assign } from "../../../core/store/engine";

describe("store serializability guards (dev)", () => {
  let warnSpy: any;

  beforeEach(() => {
    debug.configure({ enabled: true, categories: ["store"] });
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  function expectWarnAt(pathFragment: string) {
    expect(warnSpy).toHaveBeenCalled();
    const messages = warnSpy.mock.calls.map((c: unknown[]) => String(c[0]));
    expect(
      messages.some(
        (m: string) =>
          m.includes("Non-serializable value") && m.includes(pathFragment)
      )
    ).toBe(true);
  }

  it("allows plain JSON-serializable initial state without warning", () => {
    store({
      count: 0,
      name: "ok",
      nested: { flag: true, list: [1, 2, null] },
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("allows computed() values in initial state and on assignment", () => {
    const s = store<{ count: number; doubled?: number }>({
      count: 2,
      // ComputedValue<number> is assignable to number, no `as any`.
      doubled: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    expect(warnSpy).not.toHaveBeenCalled();
    expect(s.doubled).toBe(4);

    s.doubled = computed(function (this: { count: number }) {
      return this.count * 3;
    });
    expect(warnSpy).not.toHaveBeenCalled();
    expect(s.doubled).toBe(6);
  });

  it("warns about functions in initial state with property path", () => {
    store({
      name: "x",
      onClick: () => {},
    });
    expectWarnAt('"onClick"');
  });

  it("warns about Map, Set, Date, Symbol, BigInt, and class instances", () => {
    class Widget {
      constructor(public id: number) {}
    }

    store({
      map: new Map([["a", 1]]),
      set: new Set([1]),
      date: new Date(),
      sym: Symbol("s"),
      big: BigInt(1),
      widget: new Widget(1),
    } as any);

    expectWarnAt('"map"');
    expectWarnAt('"set"');
    expectWarnAt('"date"');
    expectWarnAt('"sym"');
    expectWarnAt('"big"');
    expectWarnAt('"widget"');
  });

  it("warns about undefined and non-finite numbers", () => {
    store({
      missing: undefined,
      nan: NaN,
      inf: Infinity,
    } as any);

    expectWarnAt('"missing"');
    expectWarnAt('"nan"');
    expectWarnAt('"inf"');
  });

  it("warns about circular references without throwing", () => {
    const circular: any = { name: "root", nested: {} };
    circular.nested.parent = circular;

    expect(() => store(circular)).not.toThrow();
    expectWarnAt("circular reference");
  });

  describe("a store inside a store", () => {
    it("does not warn, also for one store in two places or a store added later", () => {
      const box = store<any>({ a: 1, list: [{ n: 1 }], sum: computed(() => 1) });
      const s = store<any>({ box, list: [box, box], deep: { box } });
      s.other = box;
      s.deep.again = box;
      s.list.push(box);
      assign(s, { last: box });
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it("warns when a store ends up inside itself", () => {
      const a = store<any>({ n: 0, deep: {}, list: [] });
      a.self = a;
      expectWarnAt('"self": circular reference');

      const b = store<any>({ holder: { a } });
      delete a.self;
      warnSpy.mockClear();
      a.b = b;
      expectWarnAt('"b": circular reference');

      delete a.b;
      warnSpy.mockClear();
      a.deep.b = b;
      expectWarnAt('"deep.b": circular reference');

      a.deep = {};
      warnSpy.mockClear();
      a.list.push(b);
      expectWarnAt("circular reference");
    });

    it("gives one warning for one mistake, also when written through the parent", () => {
      const box = store<any>({ list: [], deep: {} });
      const s = store<any>({ box });
      const writes = [
        () => (s.box.parent = s),
        () => (s.box.deep.parent = s),
        () => s.box.list.push(s),
        () => (s.box.run = () => {}),
        () => (s.boxes = [box, box, { box }]),
      ];
      const counts = writes.map((write) => {
        warnSpy.mockClear();
        write();
        return warnSpy.mock.calls.length;
      });
      expect(counts).toEqual([1, 1, 1, 1, 1]);
    });

    it("looks at a store that many stores share only once", () => {
      let reads = 0;
      const row = {};
      Object.defineProperty(row, "n", { enumerable: true, value: 1 });
      const shared = store<any>({
        row: new Proxy(row, {
          ownKeys: (target) => (reads++, Reflect.ownKeys(target)),
        }),
      });
      const many = Array.from({ length: 50 }, () => store<any>({ shared }));
      const s = store<any>({});
      reads = 0;
      s.many = many;
      expect(reads).toBe(1);
    });

    it("looking for a circle does not make the running reader depend on the store", () => {
      const box = store<any>({ a: 1 });
      let runs = 0;
      const reader = computed(() => {
        store<any>({ n: 0 }).box = box;
        return ++runs;
      });
      reader();
      box.a++;
      expect(reader()).toBe(1);
    });
  });

  it("warns about nested non-serializable values with dotted paths", () => {
    store({
      user: {
        profile: {
          save: () => {},
        },
      },
    });
    expectWarnAt('"user.profile.save"');
  });

  it("warns when assigning non-serializable values through the proxy", () => {
    const s = store<{ count: number; handler?: () => void; nested: { fn?: () => void } }>({
      count: 0,
      nested: {},
    });
    warnSpy.mockClear();

    s.handler = () => {};
    expectWarnAt('"handler"');

    warnSpy.mockClear();
    s.nested.fn = () => {};
    expectWarnAt('"nested.fn"');
  });

  it("warns once per kind for 100 rows with Dates, with the first path and a count", () => {
    const rows = Array.from({ length: 100 }, (_, id) => ({
      id,
      at: new Date(0),
      tags: new Set<string>(),
    }));
    const s = store<any>({ rows });

    expect(warnSpy.mock.calls.map((call: unknown[]) => String(call[0]))).toEqual([
      '[jods:store] Non-serializable value at "rows[0].at": Date is not JSON-serializable (use an ISO string) (99 more with the same problem). jods store state should be JSON-serializable (or a computed() value).',
      '[jods:store] Non-serializable value at "rows[0].tags": Set is not JSON-serializable (99 more with the same problem). jods store state should be JSON-serializable (or a computed() value).',
    ]);
    expect(s.rows).toHaveLength(100);

    // A later check still reports its own values.
    warnSpy.mockClear();
    s.other = [new Date(0), new Date(1)];
    s.single = new Date(2);
    expect(warnSpy.mock.calls.map((call: unknown[]) => String(call[0]))).toEqual([
      '[jods:store] Non-serializable value at "other[0]": Date is not JSON-serializable (use an ISO string) (1 more with the same problem). jods store state should be JSON-serializable (or a computed() value).',
      '[jods:store] Non-serializable value at "single": Date is not JSON-serializable (use an ISO string). jods store state should be JSON-serializable (or a computed() value).',
    ]);
  });

  it("does not throw, store still works with warned values", () => {
    const s = store<{ fn?: () => string }>({ fn: () => "hi" });
    expect(typeof s.fn).toBe("function");
    expect(s.fn!()).toBe("hi");
  });
});
