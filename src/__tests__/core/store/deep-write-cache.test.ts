import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { json } from "../../../core/json";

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
    s.subscribe(sub);
    sub.mockClear();

    s.profile.prefs.nested.meta.version = 9;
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
    s.subscribe(sub);
    sub.mockClear();

    s.profile.prefs.nested.meta.version = 1;
    expect(sub).not.toHaveBeenCalled();
  });
});
