import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { json } from "../../../json";
import { flush, onUpdate } from "../../../index";

/**
 * Regression coverage for #89 nested child-proxy caching:
 * - repeated deep reads reuse the same child proxy
 * - replacing a nested object invalidates the cached child
 * - #72 nested notify + json() stay correct
 */
describe("deep write child proxy cache (#89)", () => {
  it("returns the same child proxy for unchanged nested objects", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1 } } } },
    });

    const a = s.profile;
    const b = s.profile;
    expect(a).toBe(b);
    expect(a.prefs).toBe(s.profile.prefs);
    expect(a.prefs.nested.meta).toBe(s.profile.prefs.nested.meta);
  });

  it("invalidates cached children when a nested object is replaced", () => {
    const s = store({
      profile: { prefs: { theme: "light", nested: { meta: { version: 1 } } } },
    });

    const prefsBefore = s.profile.prefs;
    s.profile.prefs = {
      theme: "dark",
      nested: { meta: { version: 2 } },
    };
    const prefsAfter = s.profile.prefs;

    expect(prefsAfter).not.toBe(prefsBefore);
    expect(prefsAfter.theme).toBe("dark");
    expect(prefsAfter.nested.meta.version).toBe(2);
  });

  it("notifies whole-store subscribers on deep writes (#72)", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1 } } } },
    });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    s.profile.prefs.nested.meta.version = 9;
    flush();
    expect(sub).toHaveBeenCalledTimes(1);
    expect(s.profile.prefs.nested.meta.version).toBe(9);
  });

  it("json() reflects deep writes and shares untouched siblings", () => {
    const s = store({
      count: 0,
      profile: { prefs: { nested: { meta: { version: 1 } } } },
    });

    const before = json(s);
    s.profile.prefs.nested.meta.version = 3;
    const after = json(s);

    expect(after.profile.prefs.nested.meta.version).toBe(3);
    expect(after.count).toBe(before.count);
  });

  it("does not notify when the deep value is unchanged", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1 } } } },
    });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    s.profile.prefs.nested.meta.version = 1;
    flush();
    expect(sub).not.toHaveBeenCalled();
  });

  it("attributes nested writes after array move (todo → done)", () => {
    const s = store({
      todo: [{ t: { done: false } }],
      done: [] as { t: { done: boolean } }[],
    });
    // Warm cache under todo.*
    void s.todo[0].t.done;
    s.done.push(s.todo[0]);
    s.todo.splice(0, 1);
    void json(s);

    s.done[0].t.done = true;
    expect(json(s).done[0].t.done).toBe(true);
  });

  it("notifies and json()-updates after shared subtree reassignment", () => {
    const s = store({
      a: { sub: { x: 1 } },
      b: { sub: { x: 2 } },
    });
    void s.a.sub;
    s.b = s.a;
    s.a = { sub: { x: 0 } };
    void json(s);

    const sub = vi.fn(() => {
      void s.b.sub.x;
    });
    onUpdate(s, sub);
    sub.mockClear();

    s.b.sub.x = 99;
    flush();
    expect(sub).toHaveBeenCalled();
    expect(json(s).b.sub.x).toBe(99);
  });

  it("nested delete after cache warm updates json()", () => {
    const s = store({
      box: { inner: { keep: 1, drop: 2 } },
    });
    void s.box.inner.drop;
    delete (s.box.inner as { drop?: number }).drop;
    expect(json(s).box.inner).toEqual({ keep: 1 });
  });

  it("array mutators with warmed cache still notify and json()", () => {
    const s = store({
      items: [{ n: { v: 1 } }, { n: { v: 2 } }],
    });
    void s.items[0].n.v;
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    s.items.push({ n: { v: 3 } });
    flush();
    expect(sub).toHaveBeenCalled();
    expect(json(s).items).toHaveLength(3);

    sub.mockClear();
    s.items[2].n.v = 9;
    flush();
    expect(sub).toHaveBeenCalled();
    expect(json(s).items[2].n.v).toBe(9);
  });
});
