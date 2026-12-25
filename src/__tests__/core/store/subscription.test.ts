import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { readersOf } from "../../../test/engineTestUtils";
import { follow } from "../../helpers/follow";

// subscribe(), seen from outside. (Until 4.7 this file called its parts with a context made by hand.)
describe("subscribe()", () => {
  it("runs at once, and again for what it read", () => {
    const s = store({ count: 0, name: "a" });
    const fn = vi.fn((state: any) => void state.count);
    s.subscribe(() => fn(s));
    expect(fn).toHaveBeenCalledTimes(1);
    s.name = "b";
    expect(fn).toHaveBeenCalledTimes(1);
    s.count = 1;
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("with skipInitialCall it first runs after a change", () => {
    const s = store({ count: 0 });
    const fn = vi.fn();
    follow(s, fn, { skipInitialCall: true });
    expect(fn).not.toHaveBeenCalled();
    s.count = 1;
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({ count: 1 }, { count: 0 });
  });

  it("one that reads nothing hears of everything", () => {
    const s: any = store({ count: 0, deep: { n: 1 } });
    const fn = vi.fn();
    follow(s, fn);
    s.count = 1;
    s.deep.n = 2;
    s.fresh = 1;
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it("follows what the last run read", () => {
    const s = store({ which: "a", a: 1, b: 1 });
    const seen: number[] = [];
    s.subscribe(() => void seen.push(s.which === "a" ? s.a : s.b));
    s.which = "b";
    s.a = 5; // not read any more
    s.b = 7;
    expect(seen).toEqual([1, 1, 7]);
  });

  it("does not run after it stopped, and nothing of it is left", () => {
    const s = store({ count: 0, deep: { n: 1 } });
    const fn = vi.fn(() => void [s.count, s.deep.n]);
    const stop = follow(s, fn);
    expect(readersOf(s)).toBeGreaterThan(0);
    stop();
    stop();
    s.count = 1;
    s.deep.n = 2;
    expect(fn).toHaveBeenCalledTimes(1);
    expect(readersOf(s)).toBe(0);
  });

  it("one that is stopped by an earlier one in the same change does not run", () => {
    const s = store({ count: 0 });
    let stop = () => {};
    s.subscribe(() => { if (s.count) stop(); });
    const fn = vi.fn(() => void s.count);
    stop = follow(s, fn);
    s.count = 1;
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
