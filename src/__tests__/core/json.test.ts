import { describe, it, expect } from "vitest";
import { batch } from "../../batch/index";
import { json } from "../../json";
import { store } from "../../core/store";
import { computed } from "../../computed";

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
});
