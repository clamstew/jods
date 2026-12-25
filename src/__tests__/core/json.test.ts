import { describe, it, expect, vi } from "vitest";
import { batch } from "../../batch/index";
import { json } from "../../json";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { onUpdate } from "../../life-cycle/on-update";

// Define interface with index signature
interface UserWithDynamicProps {
  firstName: string;
  lastName: string;
  // any is essential for the computed properties pattern
  [key: string]: any;
}

describe("json", () => {
  it("should return a copy of the store state", () => {
    const testStore = store({ count: 0, name: "test" });
    const result = json(testStore);

    expect(result).toEqual({ count: 0, name: "test" });
    expect(result).not.toBe(testStore.getState()); // Should be a new object
  });

  it("should evaluate computed properties", () => {
    const testStore = store({
      firstName: "Burt",
      lastName: "Macklin",
    });

    // @ts-expect-error - Dynamic property addition for test purposes
    testStore.fullName = computed(
      () => `${testStore.firstName} ${testStore.lastName}`
    );

    const result = json(testStore);
    expect(result).toEqual({
      firstName: "Burt",
      lastName: "Macklin",
      fullName: "Burt Macklin",
    });
  });

  it("should handle nested objects", () => {
    const testStore = store({
      user: {
        profile: {
          name: "Burt",
          age: 30,
        },
        settings: {
          theme: "dark",
        },
      },
    });

    const result = json(testStore);
    expect(result).toEqual({
      user: {
        profile: {
          name: "Burt",
          age: 30,
        },
        settings: {
          theme: "dark",
        },
      },
    });
  });

  it("should handle arrays", () => {
    const testStore = store({
      items: [1, 2, 3],
      users: [{ name: "Burt" }, { name: "Michael" }],
    });

    const result = json(testStore);
    expect(result).toEqual({
      items: [1, 2, 3],
      users: [{ name: "Burt" }, { name: "Michael" }],
    });
  });

  it("should handle computed values in nested objects", () => {
    const testStore = store<{ user: UserWithDynamicProps }>({
      user: {
        firstName: "Burt",
        lastName: "Macklin",
      },
    });

    testStore.user.fullName = computed(
      () => `${testStore.user.firstName} ${testStore.user.lastName}`
    );

    const result = json(testStore);
    expect(result).toEqual({
      user: {
        firstName: "Burt",
        lastName: "Macklin",
        fullName: "Burt Macklin",
      },
    });
  });

  describe("structural sharing / snapshot cache", () => {
    it("returns the same root object when called twice with no writes", () => {
      const testStore = store({
        count: 0,
        nested: { keep: true, deep: { v: 1 } },
      });

      const a = json(testStore);
      const b = json(testStore);
      expect(a).toBe(b);
    });

    it("reuses unchanged nested object identity after a shallow write", () => {
      const testStore = store({
        count: 0,
        flags: { active: true, dirty: false },
        profile: { name: "Ada", prefs: { theme: "light" } },
        items: [{ id: 1 }, { id: 2 }],
      });

      const before = json(testStore);
      testStore.count = 1;
      const after = json(testStore);

      expect(after).not.toBe(before);
      expect(after.count).toBe(1);
      expect(after.flags).toBe(before.flags);
      expect(after.profile).toBe(before.profile);
      expect(after.profile.prefs).toBe(before.profile.prefs);
      expect(after.items).toBe(before.items);
      expect(after.items[0]).toBe(before.items[0]);
    });

    it("rebuilds every top-level key after nested writes to more than one key", () => {
      const testStore = store({
        items: [1, 2] as number[],
        user: { name: "a" },
      });

      json(testStore);
      testStore.items.push(3);
      testStore.user.name = "b";
      expect(json(testStore)).toEqual({
        items: [1, 2, 3],
        user: { name: "b" },
      });
      expect(testStore.getState()).toEqual({
        items: [1, 2, 3],
        user: { name: "b" },
      });

      const batched = store({
        items: [1, 2] as number[],
        user: { name: "a" },
      });
      json(batched);
      batch(batched, () => {
        batched.items.push(3);
        batched.user.name = "b";
      });
      expect(json(batched)).toEqual({
        items: [1, 2, 3],
        user: { name: "b" },
      });

      const swapped = store({
        obj: { x: undefined as undefined | number } as {
          x?: undefined | number;
          y?: undefined | number;
        },
      });
      json(swapped);
      delete swapped.obj.x;
      swapped.obj.y = undefined;
      expect(Object.keys(json(swapped).obj)).toEqual(["y"]);
      expect(Object.keys(swapped.obj)).toEqual(["y"]);

      for (const key of ["toString", "hasOwnProperty", "valueOf"] as const) {
        const protoStore = store({
          obj: { [key]: Object.prototype[key] } as Record<string, unknown>,
          extra: { v: 0 },
        });
        json(protoStore);
        delete protoStore.obj[key];
        protoStore.obj.other = 1;
        protoStore.extra.v = 1;
        expect(Object.keys(json(protoStore).obj)).toEqual(["other"]);
        expect(JSON.stringify(json(protoStore).obj)).toBe('{"other":1}');
        expect(JSON.stringify(protoStore.getState().obj)).toBe('{"other":1}');
      }

      const named = store({
        obj: { toString: "x" } as { toString: string; other?: number },
      });
      json(named);
      delete (named.obj as { toString?: string }).toString;
      named.obj.other = 1;
      expect(Object.keys(json(named).obj)).toEqual(["other"]);
      expect(JSON.stringify(json(named).obj)).toBe('{"other":1}');

      const snap = computed(() => JSON.stringify(json(testStore)));
      expect(snap()).toBe(
        JSON.stringify({ items: [1, 2, 3], user: { name: "b" } })
      );
      testStore.items.push(4);
      testStore.user.name = "c";
      expect(snap()).toBe(
        JSON.stringify({ items: [1, 2, 3, 4], user: { name: "c" } })
      );
    });

    it("does not reuse identity for changed nested subtrees", () => {
      const testStore = store({
        count: 0,
        flags: { active: true },
        profile: {
          name: "Ada",
          prefs: { theme: "light", nested: { version: 1 } },
        },
      });

      const before = json(testStore);
      testStore.profile.prefs.nested.version = 2;
      const after = json(testStore);

      expect(after.flags).toBe(before.flags);
      expect(after.profile).not.toBe(before.profile);
      expect(after.profile.prefs).not.toBe(before.profile.prefs);
      expect(after.profile.prefs.nested).not.toBe(before.profile.prefs.nested);
      expect(after.profile.prefs.nested.version).toBe(2);
      // Unrelated sibling on the changed parent can still be shared when it is a nested object
      expect(after.profile.name).toBe(before.profile.name);
    });

    it("preserves deep equality with computeds after structural sharing", () => {
      const testStore = store({
        firstName: "Burt",
        lastName: "Macklin",
        meta: { role: "agent" },
      });
      // @ts-expect-error - dynamic computed for test
      testStore.fullName = computed(
        () => `${testStore.firstName} ${testStore.lastName}`
      );

      const before = json(testStore);
      testStore.firstName = "Michael";
      const after = json(testStore);

      expect(after).toEqual({
        firstName: "Michael",
        lastName: "Macklin",
        meta: { role: "agent" },
        fullName: "Michael Macklin",
      });
      expect(after.meta).toBe(before.meta);
    });

    it("handles circular references with cached snapshots", () => {
      const circular: any = { name: "root", nested: {} };
      circular.nested.parent = circular;
      const testStore = store(circular);

      const a = json(testStore);
      expect(a).toBeDefined();
      expect(a.name).toBe("root");
      expect(a.nested.parent).toBeDefined();
      // Root circularity may not be identity-equal after getState() (shallow
      // init copy); ensure we still produce a stable cached snapshot.
      const a2 = json(testStore);
      expect(a2).toBe(a);

      testStore.name = "updated";
      const b = json(testStore);
      expect(b).not.toBe(a);
      expect(b.name).toBe("updated");
      expect(b.nested.parent).toBeDefined();
    });
  });

  describe("cross-store computed freshness (#203)", () => {
    it("refreshes initial cross-store computed after foreign array push and splice", () => {
      const orders = store({ items: [10, 20] as number[] });
      const analytics = store({
        total: computed(() => orders.items.reduce((a, b) => a + b, 0)),
      });

      expect(json(analytics)).toEqual({ total: 30 });

      orders.items.push(30);
      expect(analytics.total).toBe(60);
      expect(json(analytics)).toEqual({ total: 60 });

      orders.items.splice(0, 1);
      expect(analytics.total).toBe(50);
      expect(json(analytics)).toEqual({ total: 50 });
    });

    it("refreshes post-assigned cross-store computed after foreign nested in-place edit", () => {
      const products = store({ items: [{ price: 10 }] });
      const analytics = store({ total: 0 as any, note: "cart" });
      analytics.total = computed(() => products.items[0].price);

      expect(json(analytics).total).toBe(10);

      products.items[0].price = 9;
      expect(analytics.total).toBe(9);
      expect(json(analytics).total).toBe(9);
      expect(json(analytics).note).toBe("cart");
    });

    it("refreshes nested computed inside an object that reads a foreign store", () => {
      const products = store({ items: [{ price: 10 }] });
      const cart = store({
        summary: {
          total: computed(() => products.items[0].price),
        },
        meta: { currency: "USD" },
      });

      const before = json(cart);
      expect(before.summary.total).toBe(10);

      products.items[0].price = 9;
      const after = json(cart);
      expect(after.summary.total).toBe(9);
      expect(after.meta).toBe(before.meta);
    });

    it("refreshes chained cross-store computeds (C -> B -> A)", () => {
      const a = store({ n: 1 });
      const b = store({ v: computed(() => a.n) });
      const c = store({ v: computed(() => b.v as number) });

      expect(json(c)).toEqual({ v: 1 });
      a.n = 2;
      expect(b.v).toBe(2);
      expect(c.v).toBe(2);
      expect(json(c)).toEqual({ v: 2 });
    });

    it("follows dynamic foreign store dependency switching", () => {
      const mode = store({ useOrders: true });
      const orders = store({ n: 1 });
      const other = store({ n: 10 });
      const analytics = store({
        total: computed(() => (mode.useOrders ? orders.n : other.n)),
      });

      expect(json(analytics).total).toBe(1);

      other.n = 11;
      expect(json(analytics).total).toBe(1);

      mode.useOrders = false;
      expect(analytics.total).toBe(11);
      expect(json(analytics).total).toBe(11);

      other.n = 12;
      expect(json(analytics).total).toBe(12);

      orders.n = 99;
      expect(json(analytics).total).toBe(12);
    });

    it("returns consistent values on repeated json() calls and keeps the plain-store cache", () => {
      const orders = store({ items: [10, 20] as number[] });
      const analytics = store({
        total: computed(() => orders.items.reduce((a, b) => a + b, 0)),
      });
      const plain = store({ count: 0, nested: { keep: true } });

      const first = json(analytics);
      const second = json(analytics);
      expect(second).toBe(first);
      expect(second.total).toBe(30);

      const plainA = json(plain);
      const plainB = json(plain);
      expect(plainB).toBe(plainA);

      orders.items.push(30);
      const after = json(analytics);
      expect(after.total).toBe(60);
      expect(after).not.toBe(first);
      expect(json(analytics)).toBe(after);
      expect(json(plain)).toBe(plainA);
    });

    it("rethrows a throwing computed on json() without corrupting a cached snapshot", () => {
      const throwing = store({
        boom: computed(() => {
          throw new Error("boom");
        }),
      });
      expect(() => json(throwing)).toThrow("boom");
      // Again, until something it read is different. In 4.7 the second call gave undefined.
      expect(() => json(throwing)).toThrow("boom");

      let fail = false;
      const foreign = store({ n: 2 });
      const s = store({
        n: 2,
        boom: computed(() => {
          if (fail) throw new Error("boom");
          return foreign.n;
        }),
      });
      const cached = json(s);
      expect(cached).toEqual({ n: 2, boom: 2 });
      expect(json(s)).toBe(cached);

      fail = true;
      foreign.n = 3;
      expect(() => json(s)).toThrow("boom");
      fail = false;
      foreign.n = 4;
      const after = json(s);
      expect(after.boom).toBe(4);
      expect(cached).toEqual({ n: 2, boom: 2 });
    });

    it("does not rewalk plain keys on repeated json() for a large computed store", () => {
      const foreign = store({ n: 1 });
      const init: Record<string, unknown> = {
        total: computed(() => foreign.n),
        box: { nested: computed(() => foreign.n * 2), keep: true },
      };
      for (let i = 0; i < 1000; i++) init["k" + i] = { n: i };
      const big = store(init);

      const first = json(big);
      const second = json(big);
      expect(second).toBe(first);
      expect(second.total).toBe(1);
      expect((second.box as { nested: number }).nested).toBe(2);
      expect((second.k999 as { n: number }).n).toBe(999);

      foreign.n = 7;
      const after = json(big);
      expect(after).not.toBe(first);
      expect(after.total).toBe(7);
      expect((after.box as { nested: number }).nested).toBe(14);
      expect(after.k0).toBe(first.k0);
      expect(json(big)).toBe(after);
    });

    it("refreshes nested array computeds and object-returning computeds", () => {
      const foreign = store({ n: 1 });
      const s = store({
        items: [{ v: computed(() => foreign.n) }],
        obj: computed(() => ({ n: foreign.n })),
      });

      const first = json(s);
      expect(first.items[0].v).toBe(1);
      expect(first.obj).toEqual({ n: 1 });
      expect(json(s)).toBe(first);

      foreign.n = 4;
      const after = json(s);
      expect(after.items[0].v).toBe(4);
      expect(after.obj).toEqual({ n: 4 });
      expect(after).not.toBe(first);
    });

    it("a subscriber that calls json() hears of what the computed values in it read", () => {
      const orders = store({ items: [10, 20] as number[] });
      const analytics = store({
        total: computed(() => orders.items.reduce((a, b) => a + b, 0)),
        note: "a",
      });

      const seen: number[] = [];
      const spy = vi.fn(() => {
        seen.push(json(analytics).total as number);
      });
      onUpdate(analytics, spy);
      spy.mockClear();
      seen.length = 0;

      // In 4.7 it did not hear of this one, and had an old total until `note` changed.
      orders.items.push(30);
      expect(seen).toEqual([60]);

      analytics.note = "b";
      expect(spy).toHaveBeenCalledTimes(2);
      expect(seen).toEqual([60, 60]);
    });
  });
});

it("reads a proxy of the app through that proxy", () => {
  const hidden = { name: "Ada", code: "1234", all: { code: "1234" } };
  const mask: ProxyHandler<any> = { get: (o, k) => (k === "code" ? "****" : Reflect.get(o, k)) };
  const s = store({ user: new Proxy(hidden, mask) });
  expect(json(s).user).toEqual({ name: "Ada", code: "****", all: { code: "1234" } });
  expect(json(new Proxy(store({ code: "1234" }), mask)).code).toBe("****");
});

it("gives back what is not an object", () => {
  for (const value of [NaN, 0, "", null, undefined, 5n, "a"]) expect(json(value as any)).toBe(value);
});
