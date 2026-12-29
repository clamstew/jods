import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { follow } from "../../helpers/follow";
import { flush, json, onUpdate } from "../../../index";

// What the traps of a store do, seen from outside. (Until 4.7 this file called the traps with parts made by hand.)
describe("a store as an object", () => {
  describe("get", () => {
    it("gives values, and a computed key gives its value", () => {
      const s = store({ count: 10, doubled: computed(() => 20) });
      expect(s.count).toBe(10);
      expect(s.doubled).toBe(20);
      expect((s as any).nothing).toBeUndefined();
    });

    it("has getState, subscribe and toJSON, which are not keys", () => {
      const s: any = store({ a: 1 });
      for (const name of ["getState", "subscribe", "toJSON"]) expect(typeof s[name]).toBe("function");
      expect(s.setState).toBeUndefined(); // until 5.0
      expect(Object.keys(s)).toEqual(["a"]);
      expect(s.toJSON()).toEqual({ a: 1 });
      expect(json(s)).not.toBe(json(s));
      const { getState } = s; // it needs no `this`
      expect(getState()).toEqual({ a: 1 });
    });

    it("a key of the app comes before a method with the same name", () => {
      const s: any = store({ getState: "mine" });
      expect(s.getState).toBe("mine");
    });

    it("a subscriber runs again for a key and a computed key it read, and for no other", () => {
      const s = store({ count: 5, other: 0, doubled: computed(function (this: any): number { return this.count * 2; }) });
      const count = vi.fn(() => void s.count), doubled = vi.fn(() => void s.doubled);
      onUpdate(s, count);
      onUpdate(s, doubled);
      s.other = 1;
      flush();
      expect([count.mock.calls.length, doubled.mock.calls.length]).toEqual([1, 1]);
      s.count = 6;
      flush();
      expect([count.mock.calls.length, doubled.mock.calls.length]).toEqual([2, 2]);
    });
  });

  describe("set", () => {
    it("tells subscribers of a value and of a new key, not of the same value", () => {
      const s: any = store({ count: 0, nan: NaN });
      const seen: string[] = [];
      follow(s, (state: any) => void seen.push(JSON.stringify(state)), { skipInitialCall: true });
      flush();
      s.count = 1;
      flush();
      s.count = 1;
      flush();
      s.nan = NaN;
      flush();
      s.fresh = "hello";
      flush();
      expect(seen).toEqual(['{"count":1,"nan":null}', '{"count":1,"nan":null,"fresh":"hello"}']);
    });

    it("calls the setter of a computed value once, and tells its readers", () => {
      const base = store({ n: 30 });
      const value: any = computed(() => base.n);
      value.set = vi.fn((v: number) => void (base.n = v));
      const s: any = store({ value });
      const seen: number[] = [];
      onUpdate(s, () => void seen.push(s.value));
      s.value = 35;
      flush();
      expect(value.set).toHaveBeenCalledTimes(1);
      expect(value.set).toHaveBeenCalledWith(35);
      expect(seen).toEqual([30, 35]);
    });

    it("a computed value without a setter is read-only", () => {
      const s: any = store({ value: computed(() => 1) });
      expect(() => { "use strict"; s.value = 2; }).toThrow(TypeError);
      expect(s.value).toBe(1);
    });
  });

  describe("delete", () => {
    it("takes the key away and tells its readers", () => {
      const s: any = store({ gone: "value", kept: 1 });
      const gone = vi.fn(() => void s.gone), kept = vi.fn(() => void s.kept);
      onUpdate(s, gone);
      onUpdate(s, kept);
      expect(delete s.gone).toBe(true);
      expect("gone" in s).toBe(false);
      expect([gone.mock.calls.length, kept.mock.calls.length]).toEqual([2, 1]);
      s.gone = "again"; // who read it still hears of it
      expect(gone).toHaveBeenCalledTimes(3);
    });

    it("a key that is not there is no change", () => {
      const s: any = store({ a: 1 });
      const fn = vi.fn(() => void Object.keys(s));
      onUpdate(s, fn);
      expect(delete s.nothing).toBe(true);
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  describe("in, Object.keys() and descriptors", () => {
    it("`in` knows values, computed keys and keys that are not there", () => {
      const s: any = store({ value: 1, late: undefined, total: computed(() => 2) });
      expect(["value", "late", "total", "nothing"].map((k) => k in s)).toEqual([true, true, true, false]);
    });

    it("each key once, computed ones too", () => {
      const s: any = store({ a: 1, c: computed(() => "c") });
      s.b = 2;
      s.a = 3;
      expect(Reflect.ownKeys(s)).toEqual(["a", "c", "b"]);
    });

    it("the descriptor of a value", () => {
      const s = store({ a: "value" });
      expect(Object.getOwnPropertyDescriptor(s, "a")).toEqual({ configurable: true, enumerable: true, writable: true, value: "value" });
      expect(Object.getOwnPropertyDescriptor(s, "nothing")).toBeUndefined();
    });
  });
});
