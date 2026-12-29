import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// `persist(storage, [a, b])` when both stores have the same key (#317): the hint
// of the development build, src/persist.dev.ts
import { filter } from "../../persist/filter";
import { flush } from "../../index";

let dev: typeof import("../../persist.dev");
let published: typeof import("../../persist");
let main: typeof import("../../index");
let warn: any;

const store = (state: object): any => main.store(state);
const computed = (run: () => any): any => main.computed(run);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules(); // each hint is given once
  main = await import("../../index");
  published = await import("../../persist");
  dev = await import("../../persist.dev");
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const hints = () =>
  warn.mock.calls.map((call: any[]) => String(call[0])).filter((text: string) => text.startsWith("[jods] "));

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

type Case = {
  stores: () => any[];
  change: (...stores: any[]) => void;
  options?: object;
};

/** Change and save, then start again with new stores. What is saved, and what is in the stores then. */
function reload(persist: any, { stores, change, options }: Case) {
  const storage = memory();
  const start = () => {
    const made = stores();
    const { denyList, allowList, sensitiveKeys, persistenceFilter, ...rest }: any = options ?? {};
    const marked = made.some((store: any) => store[published.NEVER_PERSIST]);
    const rules = denyList || allowList || sensitiveKeys || persistenceFilter || marked;
    return [made, persist(storage, made, { key: "k", ...rest, ...(rules ? { filter: filter({ denyList, allowList, sensitiveKeys, persistenceFilter }) } : {}) })];
  };
  const [first, stop] = start();
  change(...first);
  flush();
  vi.advanceTimersByTime(200);
  stop();
  const [second] = start();
  return [Object.fromEntries(storage.data), second.map((s: any) => ({ ...main.json(s), reset: s.reset?.() }))];
}

const two = (a: () => object, b: () => object) => () => [store(a()), store(b())];
const both = (a: any, b: any) => {
  a.n = 10;
  flush();
  b.n = 20;
  flush();
};
const n = two(() => ({ n: 1, x: 1 }), () => ({ n: 2, y: 1 }));
const never = (state: object, keys: string[]) => store({ ...state, [published.NEVER_PERSIST]: keys });

describe("two stores with the same key in one persist()", () => {
  it("exports the same names as the published one", () => {
    expect(Object.keys(dev).sort()).toEqual(Object.keys(published).sort());
  });

  it.each<[string, Case, string]>([
    ["both changed", { stores: n, change: both }, '"n"'],
    ["only the last one changed", { stores: n, change: (_a, b) => void (b.n = 20) }, '"n"'],
    ["the start values differ", { stores: n, change: (a) => void a.x++ }, '"n"'],
    [
      "a key that is added later",
      {
        stores: two(() => ({ x: 1 }), () => ({ y: 1 })),
        change: (a, b) => {
          a.late = 1;
          b.late = 2;
        },
      },
      '"late"',
    ],
    [
      "lists, and a third store between them",
      {
        stores: () => [store({ items: [1] }), store({ x: 1 }), store({ items: [] as number[] })],
        change: (a) => void a.items.push(2),
      },
      '"items"',
    ],
    [
      "four keys in one hint",
      {
        stores: two(() => ({ a: 1, b: 1, c: 1, d: 1 }), () => ({ a: 2, b: 2, c: 2, d: 2 })),
        change: (a) => void (a.a = 3),
      },
      '"a", "b", "c", … with',
    ],
    ["another key is left out", { stores: n, change: both, options: { denyList: ["x"] } }, '"n"'],
    // The last store's rules decide about saving, and the first store still gets the value
    [
      "NEVER_PERSIST in the first store only",
      { stores: () => [never({ n: 1 }, ["n"]), store({ n: 2 })], change: both },
      '"n"',
    ],
  ])("names the key: %s", (_name, test, names) => {
    const saved = reload(dev.persist, test);
    expect(hints()).toEqual([expect.stringContaining(`stores that have ${names}`)]);
    expect(hints()[0]).toContain("Give the key another name");
    expect(saved).toEqual(reload(published.persist, test));
  });

  it("says what really happens", () => {
    const [saved, [a, b]] = reload(dev.persist, { stores: n, change: both }) as any;
    expect(JSON.parse(saved.k).n).toBe(20); // one value: the one of the last store
    expect(a.n).toBe(20); // the first store gets it
    expect(b.n).toBe(2); // the other one has its start value
    expect(hints()).toHaveLength(1);
  });

  it("two calls, as the hint says: both values are still there", () => {
    const storage = memory();
    const start = () => {
      const [a, b] = n();
      dev.persist(storage, a, { key: "a" });
      flush();
      dev.persist(storage, b, { key: "b" });
      flush();
      return [a, b];
    };
    both(...(start() as [any, any]));
    flush();
    vi.advanceTimersByTime(200);
    expect(start().map((s: any) => s.n)).toEqual([10, 20]);
    expect(hints()).toEqual([]);
  });

  it("in an app that has saved data: another name keeps it, two calls do not load it", () => {
    const storage = memory();
    storage.data.set("k", '{"n":10,"y":21}'); // from when only the first store had `n`
    const stores = () => [store({ n: 1 }), store({ y: 0, other: 2 })];
    const renamed = stores();
    dev.persist(storage, renamed, { key: "k" });
    flush();
    expect(renamed.map(main.json)).toEqual([{ n: 10 }, { y: 21, other: 2 }]);

    const apart = stores();
    apart.forEach((s, i) => dev.persist(storage, s, { key: "ab"[i] }));
    flush();
    expect(apart.map(main.json)).toEqual([{ n: 1 }, { y: 0, other: 2 }]);
    expect(hints()).toEqual([]);
  });

  it.each<[string, Case]>([
    ["no key in common", { stores: two(() => ({ a: 1 }), () => ({ b: 1 })), change: (a) => void a.a++ }],
    ["one store in a list", { stores: () => [store({ n: 1 })], change: (a) => void a.n++ }],
    [
      "the same store twice",
      { stores: () => ((s) => [s, s])(store({ n: 1 })), change: (a) => void a.n++ },
    ],
    ["denyList", { stores: n, change: both, options: { denyList: ["n"] } }],
    ["sensitiveKeys", { stores: n, change: both, options: { sensitiveKeys: ["n"] } }],
    ["allowList", { stores: n, change: both, options: { allowList: ["x", "y"] } }],
    ["persistenceFilter", { stores: n, change: both, options: { persistenceFilter: (key: string) => key !== "n" } }],
    // The two values differ only in what is not saved
    [
      "a filter inside the key",
      {
        stores: two(() => ({ user: { name: "Pip", token: 1 }, x: 1 }), () => ({ user: { name: "Pip", token: 2 } })),
        change: (a) => void a.x++,
        options: { sensitiveKeys: ["token"] },
      },
    ],
    [
      "the same data with its keys in another order",
      {
        stores: two(() => ({ user: { id: 1, name: "Pip" }, x: 1 }), () => ({ user: { name: "Pip", id: 1 } })),
        change: (a) => void a.x++,
      },
    ],
    ["partial leaves it out", { stores: n, change: both, options: { partial: ({ x, y }: any) => ({ x, y }) } }],
    [
      "NEVER_PERSIST in both",
      { stores: () => [never({ n: 1, x: 1 }, ["n"]), never({ n: 2, y: 1 }, ["n"])], change: both },
    ],
    [
      "a serializer of the app, which can leave it out",
      { stores: n, change: both, options: { serialize: ({ x, y }: any) => JSON.stringify({ x, y }) } },
    ],
    [
      "version belongs to persist()",
      {
        stores: two(() => ({ version: "a", x: 1 }), () => ({ version: "b" })),
        change: (a) => void a.x++,
        options: { version: 2 },
      },
    ],
    [
      "methods with the same name",
      {
        stores: two(() => ({ x: 1, reset() { return 1; } }), () => ({ y: 1, reset() { return 2; } })),
        change: (a) => void a.x++,
      },
    ],
    [
      "a computed in the second store",
      { stores: two(() => ({ n: 1 }), () => ({ y: 1, n: computed(() => 5) })), change: (a) => void a.n++ },
    ],
    [
      "the same constant, null and undefined",
      {
        stores: two(() => ({ x: 1, type: "x", user: null }), () => ({ y: 1, type: "x", user: undefined })),
        change: (a) => void a.x++,
      },
    ],
    [
      "one store follows the other",
      {
        stores: () => {
          const [a, b]: any[] = [store({ user: { name: "" }, x: 1 }), store({ user: { name: "" } })];
          main.onUpdate(a, () => {
            if (b.user.name !== a.user.name) b.user = { name: a.user.name };
          });
          return [a, b];
        },
        change: (a) => void (a.user.name = "Pip"),
      },
    ],
  ])("is quiet: %s", (_name, test) => {
    const saved = reload(dev.persist, test);
    expect(hints()).toEqual([]);
    expect(saved).toEqual(reload(published.persist, test));
  });

  it("is quiet when partial picks the value of the first store, or a part of it", () => {
    let a: any;
    const stores = () => [(a = store({ n: [1, 2, 3] })), store({ n: [9] })];
    for (const partial of [() => ({ n: a.n }), () => ({ n: a.n.slice(-2) })])
      reload(dev.persist, { stores, change: () => void a.n.push(4), options: { partial } });
    expect(hints()).toEqual([]);
  });
});

describe("the development persist() does what the published one does", () => {
  /** What the app sees of one call. */
  const watch = (persist: any) => {
    const seen: any[] = [];
    const [a, b]: any[] = n();
    const options: any = {
      get key() {
        seen.push("key");
        flush();
        return "k";
      },
      calls: 0,
      debounceMs: 0,
      partial(state: any) {
        seen.push(["partial", ++this.calls, state]);
        flush();
        return state;
      },
      onError: (err: Error, operation: string) => seen.push([err.message, operation]),
    };
    const storage = memory();
    let full = false;
    storage.setItem = (key, value) => {
      if (full) throw new Error("full");
      storage.data.set(key, value);
    };
    flush();
    const stop = persist(storage, [a, b], options);
    seen.push(published.getPersistMeta(a)!.storage === storage);
    flush();
    a.n = 5;
    flush();
    vi.advanceTimersByTime(10);
    options.filter = filter({ denyList: ["x"] });
    flush(); // changed later
    b.n = 6;
    flush();
    vi.advanceTimersByTime(10);
    full = true;
    a.n = 7;
    flush();
    stop();
    return [seen, options.calls, [...storage.data], published.isPersisted(a)];
  };

  it("reads the options in the same way, also later ones", () => {
    expect(watch(dev.persist)).toEqual(watch(published.persist));
    expect(hints()).toHaveLength(1);
  });

  it("takes options that are frozen or missing", () => {
    for (const options of [undefined, Object.freeze({ key: "jods" }), Object.assign(Object.create(null), { debounceMs: 1 })]) {
      const storage = memory();
      const [a, b]: any[] = n();
      dev.persist(storage, [a, b], options);
      flush();
      a.n = 3;
      flush();
      vi.advanceTimersByTime(200);
      expect([...storage.data]).toEqual([["jods", '{"n":2,"x":1,"y":1}']]);
    }
  });

  it("throws the same errors", () => {
    const s = store({ a: 1 });
    for (const args of [["k", s], [memory(), [s, {}]], [memory(), [s, s], "k"], [memory(), [s, s], null], [s, [s, s]]]) {
      const [mine, real] = [dev, published].map(({ persist }) => {
        try {
          return (persist as any)(...args);
        } catch (err) {
          return String(err);
        }
      });
      expect(mine).toMatch(/^TypeError/);
      expect(mine).toBe(real);
    }
  });

  it("runs no computed more often, and a reader does not follow what only the hint reads", () => {
    const counts = [dev, published].map(({ persist }) => {
      const runs = [0, 0];
      const a: any = store({ n: 1, x: 1, double: computed(() => (runs[0]++, a.x * 2)) });
      const b: any = store({ n: 2 });
      const stop = persist(memory(), [a, b], { key: "k", partial: () => ({ n: 2 }) }) as () => void;
      a.x = 2;
      // Stopping saves at once, here while a computed is running
      const reader = computed(() => (runs[1]++, stop(), 0)) as any;
      reader();
      const before = runs[1];
      a.x = 3;
      b.n = 4;
      reader();
      return [runs[0], runs[1] - before];
    });
    expect(counts[0]).toEqual(counts[1]);
    expect(hints()).toHaveLength(1);
  });

  it("works with async storage", async () => {
    vi.useRealTimers();
    const { data, ...storage } = memory();
    data.set("k", '{"n":7}');
    flush();
    const later = { ...storage, getItem: async (key: string) => storage.getItem(key) };
    const [a, b]: any[] = n();
    const stop = await dev.persist(later, [a, b], { key: "k" });
    expect([a.n, b.n]).toEqual([7, 2]); // as before: old data still loads
    b.n = 8;
    flush();
    stop();
    flush();
    expect(data.get("k")).toContain('"n":8');
    expect(hints()).toHaveLength(1);
  });
});
