import { describe, expect, it, vi } from "vitest";
import { computed, onUpdate, store } from "../../../index";

describe("onUpdate", () => {
  it("runs now, and again when something it read changed", () => {
    const s = store({ first: "Burt", last: "Macklin", mood: "calm" }), seen: string[] = [];
    onUpdate(s, () => void seen.push(s.first + " " + s.last));
    s.first = "Michael";
    s.mood = "happy";
    s.last = "Scott";
    expect(seen).toEqual(["Burt Macklin", "Michael Macklin", "Michael Scott"]);
  });

  it("follows computed values, and what is deep inside", () => {
    const s = store({ n: 1, twice: computed((): number => s.n * 2), user: { address: { city: "Rome" } } }) as any;
    const seen: unknown[] = [];
    onUpdate(s, () => void seen.push([s.twice, s.user.address.city]));
    s.n = 2;
    s.user.address.city = "Oslo";
    s.user = { address: { city: "Bern" } };
    expect(seen).toEqual([[2, "Rome"], [4, "Rome"], [4, "Oslo"], [4, "Bern"]]);
  });

  it("hears of every change when it reads nothing", () => {
    const s = store<any>({ a: 1, list: [{ n: 1 }] }), fn = vi.fn();
    onUpdate(s, fn);
    s.a = 2;
    s.list[0].n = 2;
    s.fresh = 1;
    delete s.fresh;
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it("gives its function no arguments", () => {
    const s = store({ a: 1 }), got: unknown[][] = [];
    onUpdate(s, (...all: unknown[]) => void got.push(all));
    s.a = 2;
    expect(got).toEqual([[], []]);
  });

  it("stops", () => {
    const s = store({ a: 1 }), fn = vi.fn(() => void s.a);
    const stop = onUpdate(s, fn);
    stop();
    s.a = 2;
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("runs once for something that is not a store, and prints what it throws", () => {
    const print = vi.spyOn(console, "error").mockImplementation(() => {}), fn = vi.fn();
    onUpdate({ a: 1 }, fn)();
    onUpdate({ a: 1 }, () => {
      throw new Error("no");
    });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });
});
