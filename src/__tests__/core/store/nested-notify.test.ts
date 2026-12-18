import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";

/**
 * Regression tests for #72: nested writes must notify store.subscribe()
 * listeners that did not read the nested path (whole-store / root-key semantics).
 */
describe("nested write notifications (#72)", () => {
  it("notifies a noop whole-store subscriber on nested writes", () => {
    const s = store({
      label: "x",
      flags: { active: true },
      profile: { prefs: { nested: { meta: { version: 1 } } } },
      items: [{ score: 1 }],
      count: 0,
    });
    const noop = vi.fn();
    s.subscribe(noop);
    noop.mockClear();

    s.label = "y";
    expect(noop).toHaveBeenCalledTimes(1);
    noop.mockClear();

    s.flags.active = false;
    expect(noop).toHaveBeenCalledTimes(1);
    noop.mockClear();

    s.profile.prefs.nested.meta.version = 2;
    expect(noop).toHaveBeenCalledTimes(1);
    noop.mockClear();

    s.items[0].score = 5;
    expect(noop).toHaveBeenCalledTimes(1);
    noop.mockClear();

    s.items.push({ score: 9 });
    expect(noop).toHaveBeenCalledTimes(1);
    noop.mockClear();

    s.flags = { active: true };
    expect(noop).toHaveBeenCalledTimes(1);
  });

  it("notifies a nested-path reader once (no double fire)", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1 } } } },
      count: 0,
    });
    const nestedReader = vi.fn((state) => {
      // Touch the deep path so this subscriber depends on it
      void state.profile.prefs.nested.meta.version;
    });
    s.subscribe(nestedReader);
    nestedReader.mockClear();

    s.profile.prefs.nested.meta.version = 2;
    expect(nestedReader).toHaveBeenCalledTimes(1);
  });

  it("does not notify when the nested value is unchanged", () => {
    const s = store({ flags: { active: true } });
    const noop = vi.fn();
    s.subscribe(noop);
    noop.mockClear();

    s.flags.active = true;
    expect(noop).not.toHaveBeenCalled();
  });

  it("stops notifying after unsubscribe", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1 } } } },
    });
    const noop = vi.fn();
    const unsubscribe = s.subscribe(noop);
    noop.mockClear();

    unsubscribe();
    s.profile.prefs.nested.meta.version = 99;
    expect(noop).not.toHaveBeenCalled();
  });

  it("notifies on deep nested delete", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1, tag: "a" } } } },
    });
    const noop = vi.fn();
    s.subscribe(noop);
    noop.mockClear();

    delete (s.profile.prefs.nested.meta as { tag?: string }).tag;
    expect(noop).toHaveBeenCalledTimes(1);
    expect(s.profile.prefs.nested.meta).not.toHaveProperty("tag");
  });

  it("notifies on depth-1 nested delete (first delete)", () => {
    const s = store({ a: { b: 1 } as { b?: number } });
    const seen: unknown[] = [];
    s.subscribe(() => {
      seen.push(s.a.b);
    });
    seen.length = 0;
    delete s.a.b;
    expect(seen).toEqual([undefined]);
  });

  it("notifies on depth-1 nested delete after a prior nested write", () => {
    const s = store({ a: { b: 1 } as { b?: number } });
    const seen: unknown[] = [];
    s.subscribe(() => {
      seen.push(s.a.b);
    });
    seen.length = 0;
    s.a.b = 2;
    delete s.a.b;
    expect(seen).toEqual([2, undefined]);
  });

  it("increments call count on depth-1 nested delete", () => {
    const s = store({ a: { c: 1 } as { c?: number } });
    let n = 0;
    s.subscribe(() => {
      n++;
      void s.a.c;
    });
    n = 0;
    delete s.a.c;
    expect(n).toBe(1);
  });
});
