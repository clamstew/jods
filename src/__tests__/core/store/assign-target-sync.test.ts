/**
 * assign(), with which history() goes back: what is stored, and what readers hear (#246).
 */

import { describe, it, expect, vi } from "vitest";
import { store, computed, type Unsubscribe, flush, json } from "../../../index";
import { batch } from "../../../batch/index";
import { assign, bare } from "../../../core/store/engine";
import { follow } from "../../helpers/follow";

type AnyStore = Record<string, any> & {
  getState: () => Record<string, unknown>;
  subscribe: (fn: () => void) => Unsubscribe;
};

function createStoreWithTarget<T extends Record<string, any>>(
  initial: T
): { s: T & AnyStore; target: Record<string, unknown> } {
  const s = store(initial) as any as T & AnyStore;
  return { s, target: bare(s) };
}

describe("assign proxy target sync (#246)", () => {
  it("keeps the raw target in sync when assign updates existing keys", () => {
    const { s, target } = createStoreWithTarget({ count: 0, name: "a" });

    assign(s, { count: 2, name: "b" });

    expect(target.count).toBe(2);
    expect(target.name).toBe("b");
    expect(s.count).toBe(2);
    expect(s.name).toBe("b");
    expect(json(s)).toEqual({ count: 2, name: "b" });
  });

  it("adds new keys to the raw target, ownKeys, and Object.keys", () => {
    const { s, target } = createStoreWithTarget({ count: 0 });

    assign(s, { extra: "yes" });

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
    assign(patched.s, { count: 4, extra: "z" });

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

    assign(s, { user: next });

    expect(target.user).toBe(next);
    expect(s.user).toEqual(next);
    expect(s.user.name).toBe("Bea");
    s.user.role = "lead";
    expect((target.user as { role: string }).role).toBe("lead");
  });

  it("keeps target in sync after delete and assign re-add", () => {
    const { s, target } = createStoreWithTarget<{
      temp?: string;
      keep: number;
    }>({ temp: "a", keep: 1 });

    delete s.temp;
    expect(Object.hasOwn(target, "temp")).toBe(false);

    assign(s, { temp: "b" });
    expect(target.temp).toBe("b");
    expect(s.temp).toBe("b");
    expect("temp" in s).toBe(true);
    expect(Object.keys(s)).toContain("temp");

    delete s.temp;
    expect(Object.hasOwn(target, "temp")).toBe(false);
    expect("temp" in s).toBe(false);
    expect(json(s)).toEqual({ keep: 1 });
  });

  it("notifies subscribers and recomputes computed() after assign", () => {
    const { s, target } = createStoreWithTarget<{
      qty: number;
      total?: number;
    }>({ qty: 1 });
    s.total = computed(function (this: { qty: number }) {
      return this.qty * 2;
    }) as any;

    const sub = vi.fn();
    follow(s, sub);
    sub.mockClear();

    assign(s, { qty: 3 });

    flush();
    expect(target.qty).toBe(3);
    expect(s.qty).toBe(3);
    expect(s.total).toBe(6);
    expect(sub).toHaveBeenCalled();
    expect(sub.mock.calls[0][0]).toMatchObject({ qty: 3, total: 6 });
  });

  it("keeps target in sync for batched assign writes", () => {
    const { s, target } = createStoreWithTarget({ a: 1, b: 2 });
    const sub = vi.fn();
    follow(s, sub);
    sub.mockClear();

    batch(s as any, () => {
      assign(s, { a: 10 });
      assign(s, { b: 20, c: 30 });
    });

    flush();
    expect(target.a).toBe(10);
    expect(target.b).toBe(20);
    expect(target.c).toBe(30);
    expect(json(s)).toEqual({ a: 10, b: 20, c: 30 });
    expect(Object.keys(s).sort()).toEqual(["a", "b", "c"]);
    expect(sub).toHaveBeenCalled();
  });
});
