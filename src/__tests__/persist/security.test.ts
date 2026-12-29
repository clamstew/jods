import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  // NEVER_PERSIST,
  // ALWAYS_PERSIST,
  shouldPersistProperty,
  applySecurityFiltering,
  filterNestedObject,
} from "../../persist/security";
import { store as createStore } from "../../core/store";
import { json } from "../../json";
import { persist } from "../../test/withFilter";
import { flush } from "../../index";
// import type { PersistOptions } from "../../persist/types";

describe("🔒 security API", () => {
  describe("shouldPersistProperty", () => {
    it("should be true by default", () => {
      expect(shouldPersistProperty("foo", "bar")).toBe(true);
    });

    // Add more tests for shouldPersistProperty
    it("should be false if the property is in the deny list", () => {
      expect(
        shouldPersistProperty("foo", "bar", [], { denyList: ["foo"] })
      ).toBe(false);
    });

    it("should be true if the property is in the allow list", () => {
      expect(
        shouldPersistProperty("foo", "bar", [], { allowList: ["foo"] })
      ).toBe(true);
    });

    it("should be false if property is in denyList, even if also in a differently targeted allowList", () => {
      expect(
        shouldPersistProperty("foo", "bar", [], {
          denyList: ["foo"],
          allowList: ["bar"],
        })
      ).toBe(false);
    });

    it("should be true if property is in allowList and not in denyList (when both lists present)", () => {
      expect(
        shouldPersistProperty("propA", "val", [], {
          allowList: ["propA"],
          denyList: ["propB"],
        })
      ).toBe(true);
    });

    it("should be false if property path is not in a specified allowList", () => {
      expect(
        shouldPersistProperty("foo", "bar", ["foo"], {
          allowList: ["bar"],
        })
      ).toBe(false);
    });

    it("should be true for everything inside an allowed parent", () => {
      expect(
        shouldPersistProperty("foo", "bar", ["foo"], { allowList: ["foo"] })
      ).toBe(true);
    });
  });

  describe("applySecurityFiltering", () => {
    it("should return state as is by default", () => {
      const store = createStore({
        data: { a: 1, b: "hello" },
        version: 1,
      });
      expect(applySecurityFiltering(store, {})).toEqual(store);
    });

    it("should return state as is by default", () => {
      const store = createStore({
        data: { a: 1, b: "hello" },
        version: 1,
      });
      expect(applySecurityFiltering(store, {})).toEqual(store);
    });

    it("should return state as is by default", () => {
      const store = createStore({
        data: { a: 1, b: "hello" },
        version: 1,
      });
      expect(applySecurityFiltering(store, {})).toEqual(store);
    });
  });

  describe("arrays and nested keys", () => {
    const state = () =>
      ({
        user: { name: "a", token: "S" },
        users: [{ name: "b", token: "S", deep: [{ token: "S", n: 1 }] }, 7],
        byId: { x: { name: "c", token: "S" }, 42: { token: "S", n: 2 } },
        tags: ["t"],
      }) as any;

    it.each(["sensitiveKeys", "denyList"])(
      "%s names a key at any depth, in arrays too",
      (option) => {
        const out = applySecurityFiltering(state(), { [option]: ["token"] });
        expect(JSON.stringify(out)).not.toContain("S");
        expect(out).toEqual({
          user: { name: "a" },
          users: [{ name: "b", deep: [{ n: 1 }] }, 7],
          byId: { x: { name: "c" }, 42: { n: 2 } },
          tags: ["t"],
        });
      }
    );

    it.each(["users.token", "users.*.token", "users.0.token"])(
      "%s means the token of every user",
      (path) => {
        const out = applySecurityFiltering(state(), { sensitiveKeys: [path] });
        expect(out.users[0].token).toBe(undefined);
        expect(out.users[0].deep[0].token).toBe("S");
        expect(out.user.token).toBe("S");
        expect(out.byId).toEqual(state().byId);
      }
    );

    it("* stands for any object key, and a trailing .* is the key itself", () => {
      const f = (path: string) =>
        applySecurityFiltering(state(), { sensitiveKeys: [path] });
      expect(f("byId.*.token").byId).toEqual({ x: { name: "c" }, 42: { n: 2 } });
      expect(f("byId.42.token").byId).toEqual({
        x: { name: "c", token: "S" },
        42: { n: 2 },
      });
      expect("tags" in f("tags.*")).toBe(false);
    });

    it("a number in a rule is an ordinary key when there is no array", () => {
      const s = { byId: { 41: { t: 1 }, 42: { t: 2 } }, totals: { 2024: 1, n: 2 } };
      const f = (o: object) => applySecurityFiltering(s as any, o);
      expect(f({ sensitiveKeys: ["byId.42"] }).byId).toEqual({ 41: { t: 1 } });
      expect(f({ denyList: ["totals.2024"] }).totals).toEqual({ n: 2 });
      expect(f({ allowList: ["totals.2024"] })).toEqual({ totals: { 2024: 1 } });
    });

    it.each(["users.name", "users.*.name"])(
      "allowList %s keeps only the name of every user",
      (path) => {
        const users = [{ name: "a", token: "S", profile: { name: "p" } }];
        expect(
          applySecurityFiltering({ users } as any, { allowList: [path] })
        ).toEqual({ users: [{ name: "a" }] });
      }
    );

    it("persistenceFilter gets a path without array indexes", () => {
      const paths: string[][] = [];
      applySecurityFiltering({ a: [{ b: 1 }] } as any, {
        persistenceFilter: (_k, _v, path) => !!paths.push(path),
      });
      expect(paths).toEqual([[], ["a"]]);
    });

    it("allowList keeps all of a listed key, unless a deeper path narrows it", () => {
      const f = (...allowList: string[]) =>
        applySecurityFiltering(state(), { allowList });
      expect(f("user", "tags")).toEqual({ user: state().user, tags: ["t"] });
      expect(f("users").users).toEqual(state().users);
      expect(f("user", "user.name")).toEqual({ user: { name: "a" } });
      expect(f("users.name")).toEqual({ users: [{ name: "b" }, 7] });
      expect(
        applySecurityFiltering(state(), {
          allowList: ["user"],
          sensitiveKeys: ["token"],
        })
      ).toEqual({ user: { name: "a" } });
    });

    it("persistenceFilter runs for keys inside array items", () => {
      const calls: string[] = [];
      const out = applySecurityFiltering(state(), {
        persistenceFilter: (key, _value, path) => {
          calls.push([...path, key].join("."));
          return key !== "token";
        },
      });
      expect(JSON.stringify(out)).not.toContain("S");
      expect(calls).toContain("users.deep.token");
    });
  });

  describe("through persist()", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    const open = (data: Record<string, string>) => ({
      getItem: (k: string) => data[k] ?? null,
      setItem: (k: string, v: string) => void (data[k] = v),
    });

    it("keeps an allowed object across a reload (the docs example)", () => {
      const data: Record<string, string> = {};
      const make = () =>
        createStore({ name: "", preferences: { lang: "en" }, tmp: 1 });
      const o = { key: "k", allowList: ["name", "preferences"] };
      const a = make();
      persist(open(data), a, o);
      flush();
      a.preferences.lang = "fr";
      flush();
      vi.advanceTimersByTime(200);
      const b = make();
      persist(open(data), b, o);
      flush();
      expect(b.preferences.lang).toBe("fr");
      expect(data.k).not.toContain("tmp");
    });

    it("filters arrays when two stores share a key", () => {
      const data: Record<string, string> = {};
      const a = createStore({ users: [{ n: 1, token: "S" }] });
      persist(open(data), [a, createStore({ b: 1 })], {
        key: "k",
        sensitiveKeys: ["token"],
      });
      flush();
      a.users.push({ n: 2, token: "S" });
      flush();
      vi.advanceTimersByTime(200);
      expect(JSON.parse(data.k)).toEqual({ users: [{ n: 1 }, { n: 2 }], b: 1 });
    });

    it("filters once per save, reports a throwing filter, and leaves json() alone", () => {
      const data: Record<string, string> = {};
      const s = createStore({ n: 0 });
      const filter = vi.fn(() => true);
      const onError = vi.fn();
      const o = { key: "k", version: 2, persistenceFilter: filter, onError };
      persist(open(data), s, o);
      for (let i = 1; i < 6; i++) s.n = i;
      vi.advanceTimersByTime(200);
      expect(filter).toHaveBeenCalledTimes(1);
      expect(JSON.parse(data.k)).toEqual({ n: 5, version: 2 });
      expect(json(s)).toEqual({ n: 5 });

      filter.mockImplementation(() => {
        throw new Error("no");
      });
      s.n = 6;
      vi.advanceTimersByTime(200);
      expect(onError).toHaveBeenCalledWith(expect.any(Error), "save");
      expect(JSON.parse(data.k).n).toBe(5);
    });
  });

  describe("filterNestedObject", () => {
    it("should return the original object if no filtering options are provided", () => {
      const state = { data: { a: 1, b: "hello" }, version: 1 };
      expect(filterNestedObject(state, [], {})).toEqual(state);
    });

    it("should correctly filter object using allowList with parent and child keys", () => {
      const state = { data: { a: 1, b: "hello" }, version: 1 };
      expect(
        filterNestedObject(state, [], { allowList: ["data", "data.a"] })
      ).toEqual({ data: { a: 1 } });
    });
  });
});
