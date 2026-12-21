/**
 * Regression tests for setState proxy-target sync and read-only computed
 * warnings (issue #246).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { store, json, computed } from "../../../index";
import { batch } from "../../../batch/index";
import { STORE_CTX } from "../../../core/store/store-meta";
import { debug } from "../../../utils/debug";

type AnyStore = Record<string, any> & {
  setState: (partial: Record<string, unknown>) => unknown;
  getState: () => Record<string, unknown>;
  subscribe: (
    fn: (state: Record<string, unknown>, prev: Record<string, unknown>) => void
  ) => () => void;
};

function createStoreWithTarget<T extends Record<string, any>>(
  initial: T
): { s: T & AnyStore; target: Record<string, unknown> } {
  const captured: object[] = [];
  const OrigProxy = globalThis.Proxy;
  globalThis.Proxy = new Proxy(OrigProxy, {
    construct(Target, args) {
      captured.push(args[0] as object);
      return Reflect.construct(Target, args);
    },
  }) as ProxyConstructor;
  try {
    const s = store(initial) as T & AnyStore;
    const target = captured.find((candidate) => STORE_CTX in candidate) as
      | Record<string, unknown>
      | undefined;
    if (!target) throw new Error("store proxy target was not captured");
    return { s, target };
  } finally {
    globalThis.Proxy = OrigProxy;
  }
}

describe("setState proxy target sync (#246)", () => {
  it("keeps the raw target in sync when setState updates existing keys", () => {
    const { s, target } = createStoreWithTarget({ count: 0, name: "a" });

    s.setState({ count: 2, name: "b" });

    expect(target.count).toBe(2);
    expect(target.name).toBe("b");
    expect(s.count).toBe(2);
    expect(s.name).toBe("b");
    expect(s.getState()).toEqual({ count: 2, name: "b" });
  });

  it("adds new keys to the raw target, ownKeys, and Object.keys", () => {
    const { s, target } = createStoreWithTarget({ count: 0 });

    s.setState({ extra: "yes" });

    expect(target.extra).toBe("yes");
    expect(Object.hasOwn(target, "extra")).toBe(true);
    expect(Object.keys(s)).toContain("extra");
    expect(Reflect.ownKeys(s)).toContain("extra");
    expect("extra" in s).toBe(true);
    expect(s.extra).toBe("yes");
  });

  it("matches direct assignment for target keys, reads, and deletes", () => {
    const assigned = createStoreWithTarget({ count: 0 });
    const patched = createStoreWithTarget({ count: 0 });

    assigned.s.count = 4;
    assigned.s.extra = "z";
    patched.s.setState({ count: 4, extra: "z" });

    expect(patched.target.count).toBe(assigned.target.count);
    expect(patched.target.extra).toBe(assigned.target.extra);
    expect(Object.keys(patched.s).sort()).toEqual(Object.keys(assigned.s).sort());
    expect(
      Reflect.ownKeys(patched.target)
        .filter((k) => typeof k === "string")
        .sort()
    ).toEqual(
      Reflect.ownKeys(assigned.target)
        .filter((k) => typeof k === "string")
        .sort()
    );

    delete assigned.s.extra;
    delete patched.s.extra;

    expect(Object.hasOwn(patched.target, "extra")).toBe(false);
    expect(Object.hasOwn(assigned.target, "extra")).toBe(false);
    expect("extra" in patched.s).toBe(false);
    expect(patched.s.extra).toBeUndefined();
    expect(Object.keys(patched.s)).toEqual(Object.keys(assigned.s));
  });

  it("syncs nested object replacements onto the raw target", () => {
    const { s, target } = createStoreWithTarget({
      user: { name: "Ada", role: "dev" },
    });
    const next = { name: "Bea", role: "qa" };

    s.setState({ user: next });

    expect(target.user).toBe(next);
    expect(s.user).toEqual(next);
    expect(s.user.name).toBe("Bea");
    s.user.role = "lead";
    expect((target.user as { role: string }).role).toBe("lead");
  });

  it("keeps target in sync after delete and setState re-add", () => {
    const { s, target } = createStoreWithTarget<{
      temp?: string;
      keep: number;
    }>({ temp: "a", keep: 1 });

    delete s.temp;
    expect(Object.hasOwn(target, "temp")).toBe(false);

    s.setState({ temp: "b" });
    expect(target.temp).toBe("b");
    expect(s.temp).toBe("b");
    expect("temp" in s).toBe(true);
    expect(Object.keys(s)).toContain("temp");

    delete s.temp;
    expect(Object.hasOwn(target, "temp")).toBe(false);
    expect("temp" in s).toBe(false);
    expect(s.getState()).toEqual({ keep: 1 });
  });

  it("notifies subscribers and recomputes computed() after setState", () => {
    const { s, target } = createStoreWithTarget<{
      qty: number;
      total?: number;
    }>({ qty: 1 });
    s.total = computed(function (this: { qty: number }) {
      return this.qty * 2;
    }) as any;

    const sub = vi.fn();
    s.subscribe(sub);
    sub.mockClear();

    s.setState({ qty: 3 });

    expect(target.qty).toBe(3);
    expect(s.qty).toBe(3);
    expect(s.total).toBe(6);
    expect(sub).toHaveBeenCalled();
    expect(sub.mock.calls[0][0]).toMatchObject({ qty: 3, total: 6 });
  });

  it("keeps target in sync for batched setState writes", () => {
    const { s, target } = createStoreWithTarget({ a: 1, b: 2 });
    const sub = vi.fn();
    s.subscribe(sub);
    sub.mockClear();

    batch(s as any, () => {
      s.setState({ a: 10 });
      s.setState({ b: 20, c: 30 });
    });

    expect(target.a).toBe(10);
    expect(target.b).toBe(20);
    expect(target.c).toBe(30);
    expect(s.getState()).toEqual({ a: 10, b: 20, c: 30 });
    expect(Object.keys(s).sort()).toEqual(["a", "b", "c"]);
    expect(sub).toHaveBeenCalled();
  });
});

describe("setState read-only computed warning (#246)", () => {
  let warnSpy: any;

  beforeEach(() => {
    debug.configure({ enabled: true, categories: ["store"] });
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  function computedWarns() {
    return warnSpy.mock.calls
      .map((call: unknown[]) => String(call[0]))
      .filter((message: string) => message.includes("read-only computed key"));
  }

  it("warns in development and leaves the computed property intact", () => {
    const s = store<{ count: number; double?: number }>({ count: 1 });
    s.double = computed(function (this: { count: number }) {
      return this.count * 2;
    }) as any;

    s.setState({ double: 99, count: 4 });

    expect(computedWarns().some((m: string) => m.includes('"double"'))).toBe(
      true
    );
    expect(s.double).toBe(8);
    expect(s.count).toBe(4);

    s.count = 5;
    expect(s.double).toBe(10);
  });

  it("warns for setState(json(s)) without corrupting computed keys", () => {
    const s = store<{ count: number; double?: number }>({ count: 2 });
    s.double = computed(function (this: { count: number }) {
      return this.count * 2;
    }) as any;

    expect(() => s.setState(json(s) as any)).not.toThrow();
    expect(computedWarns().some((m: string) => m.includes('"double"'))).toBe(
      true
    );
    expect(s.double).toBe(4);

    s.count = 3;
    expect(s.double).toBe(6);
  });

  it("does not warn when setState assigns a new computed() definition", () => {
    const s = store<{ count: number; double?: number }>({ count: 2 });
    s.double = computed(function (this: { count: number }) {
      return this.count * 2;
    }) as any;
    warnSpy.mockClear();

    s.setState({
      double: computed(function (this: { count: number }) {
        return this.count * 3;
      }),
    } as any);

    expect(computedWarns()).toEqual([]);
    expect(s.double).toBe(6);
  });

  it("does not warn when setState targets a writable computed key", () => {
    const s = store<{ n: number; plus?: number }>({ n: 1 });
    const writable = computed(function (this: { n: number }) {
      return this.n + 1;
    }) as any;
    writable.set = function (this: { n: number }, value: number) {
      this.n = value - 1;
    };
    s.plus = writable;
    warnSpy.mockClear();

    s.setState({ plus: 10 });

    expect(computedWarns()).toEqual([]);
    // setState still skips computed keys; writable setters stay on assignment.
    expect(s.n).toBe(1);
    expect(s.plus).toBe(2);
  });

  it("does not warn when NODE_ENV is production", () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const s = store<{ count: number; double?: number }>({ count: 1 });
      s.double = computed(function (this: { count: number }) {
        return this.count * 2;
      }) as any;
      warnSpy.mockClear();

      s.setState({ double: 50 });

      expect(computedWarns()).toEqual([]);
      expect(s.double).toBe(2);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });
});
