import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { json } from "../../../json";
import { flush, onUpdate } from "../../../index";

/**
 * Regression coverage for #92 lazy nested signals + version bumps:
 * - untracked deep writes still notify whole-store subscribers (#72)
 * - tracked reads (computed) still invalidate
 * - array mutations stay consistent
 */
describe("lazy nested signals (#92)", () => {
  it("notifies whole-store subscribers on deep writes without prior nested reads", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1 } } } },
    });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    // Never read the nested path before writing (untracked / no nested signals).
    s.profile.prefs.nested.meta.version = 7;
    flush();
    expect(sub).toHaveBeenCalledTimes(1);
    expect(s.profile.prefs.nested.meta.version).toBe(7);
  });

  it("invalidates a computed that reads a nested path", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1 } } } },
      label: computed(function (this: any) {
        return `v${this.profile.prefs.nested.meta.version}`;
      }),
    });

    expect(s.label).toBe("v1");
    s.profile.prefs.nested.meta.version = 3;
    expect(s.label).toBe("v3");
  });

  it("keeps array push/splice readable after mutation", () => {
    const s = store({
      items: [{ id: 1 }, { id: 2 }],
    });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    s.items.push({ id: 3 });
    flush();
    expect(s.items.length).toBe(3);
    expect(s.items[2].id).toBe(3);
    expect(sub).toHaveBeenCalledTimes(1);

    s.items.splice(1, 1);
    flush();
    expect(s.items.map((i) => i.id)).toEqual([1, 3]);
  });

  it("json() reflects nested writes after untracked deep updates", () => {
    const s = store({
      profile: { prefs: { nested: { meta: { version: 1 } } } },
    });
    s.profile.prefs.nested.meta.version = 4;
    expect(json(s).profile.prefs.nested.meta.version).toBe(4);
  });

  it("does not notify when nested value is unchanged", () => {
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
});
