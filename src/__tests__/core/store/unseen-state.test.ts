import { describe, expect, it } from "vitest";
import { computed, store } from "../../../index";

describe("subscribers that take no arguments", () => {
  it("do not change what a later (state, previous) subscriber receives", () => {
    const s = store<Record<string, number>>({ a: 1, b: 1 });
    let runs = 0;
    s.subscribe(() => {
      runs++;
      void s.a;
    });
    s.a = 2;
    s.a = 3;
    const seen: unknown[] = [];
    const stop = s.subscribe((state: any, previous: any) => {
      seen.push([{ ...state }, { ...previous }]);
    });
    const kept: any[] = [];
    s.subscribe((state: any) => void kept.push(state));
    s.a = 4;
    stop();
    s.b = 5;
    expect(seen.at(-1)).toEqual([
      { a: 4, b: 1 },
      { a: 3, b: 1 },
    ]);
    // Snapshots a subscriber kept are not written to by later writes.
    expect(kept.map((k) => [k.a, k.b])).toEqual([
      [3, 1],
      [4, 1],
      [4, 5],
    ]);
    expect(runs).toBe(4);
  });

  it("give the new state to a subscriber added while setState notifies", () => {
    const s = store<Record<string, string>>({});
    const seen: unknown[] = [];
    let added = false;
    s.subscribe(
      () => {
        if (added) return;
        added = true;
        s.subscribe((state: any) => void seen.push({ ...state }));
      },
      { skipInitialCall: true },
    );
    s.setState({ a: "1", b: "2" });
    expect(seen[0]).toEqual({ a: "1", b: "2" });
  });

  it("still pass state to functions that read `arguments`, rest, or defaults", () => {
    const s = store({ n: 0 });
    const got: number[] = [];
    s.subscribe(function () {
      got.push((arguments as any)[0].n);
    });
    s.subscribe((...args: any[]) => void got.push(args[0].n));
    s.subscribe((state: any = {}) => void got.push(state.n));
    got.length = 0;
    s.n = 1;
    expect(got).toEqual([1, 1, 1]);
  });

  it("still pass state when the engine keeps no function source (Hermes)", () => {
    const real = Function.prototype.toString;
    const s = store({ a: 0, b: 0 });
    const got: unknown[] = [];
    const rest = (...args: any[]) => void got.push({ ...args[1] });
    Function.prototype.toString = function () {
      return this === rest ? "function (){ [bytecode] }" : real.call(this);
    };
    try {
      s.subscribe(rest, { skipInitialCall: true });
    } finally {
      Function.prototype.toString = real;
    }
    s.a = 1;
    s.b = 2;
    expect(got.at(-1)).toEqual({ a: 1, b: 0 });
  });

  it("still evaluate computed keys on each write", () => {
    const s = store<any>({ n: 1 });
    s.double = computed(() => s.n * 2);
    s.subscribe(() => void s.n);
    s.n = 5;
    expect(s.double).toBe(10);
  });
});
