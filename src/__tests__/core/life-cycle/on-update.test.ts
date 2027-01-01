import { describe, expect, it, vi } from "vitest";
import { computed, onUpdate, store, flush } from "../../../index";

describe("onUpdate", () => {
  it("runs now, and again when something it read changed", () => {
    const s = store({ first: "Burt", last: "Macklin", mood: "calm" }), seen: string[] = [];
    onUpdate(s, () => void seen.push(s.first + " " + s.last));
    flush();
    s.first = "Michael";
    flush();
    s.mood = "happy";
    flush();
    s.last = "Scott";
    flush();
    expect(seen).toEqual(["Burt Macklin", "Michael Macklin", "Michael Scott"]);
  });

  it("follows computed values, and what is deep inside", () => {
    const s = store({ n: 1, twice: computed((): number => s.n * 2), user: { address: { city: "Rome" } } }) as any;
    const seen: unknown[] = [];
    onUpdate(s, () => void seen.push([s.twice, s.user.address.city]));
    flush();
    s.n = 2;
    flush();
    s.user.address.city = "Oslo";
    flush();
    s.user = { address: { city: "Bern" } };
    flush();
    expect(seen).toEqual([[2, "Rome"], [4, "Rome"], [4, "Oslo"], [4, "Bern"]]);
  });

  it("hears of every change when it reads nothing", () => {
    const s = store<any>({ a: 1, list: [{ n: 1 }] }), fn = vi.fn();
    onUpdate(s, fn);
    flush();
    s.a = 2;
    flush();
    s.list[0].n = 2;
    flush();
    s.fresh = 1;
    flush();
    delete s.fresh;
    flush();
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it("gives its function no arguments", () => {
    const s = store({ a: 1 }), got: unknown[][] = [];
    onUpdate(s, (...all: unknown[]) => void got.push(all));
    s.a = 2;
    flush();
    expect(got).toEqual([[], []]);
  });

  it("stops", () => {
    const s = store({ a: 1 }), fn = vi.fn(() => void s.a);
    const stop = onUpdate(s, fn);
    stop();
    s.a = 2;
    flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("runs once for something that is not a store", () => {
    const fn = vi.fn();
    onUpdate({ a: 1 }, fn)();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("throws at once when the callback of something that is not a store throws", () => {
    const print = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => {
      onUpdate({ a: 1 }, () => {
        throw new Error("no");
      });
    }).toThrow("no");
    expect(print).not.toHaveBeenCalled();
    print.mockRestore();
  });
});
