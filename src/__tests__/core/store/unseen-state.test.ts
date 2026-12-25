import { describe, expect, it } from "vitest";
import { computed, store } from "../../../index";
import { assign } from "../../../core/store/engine";
import { follow } from "../../helpers/follow";

describe("subscribers that take no arguments", () => {
  it("do not change what a later one sees", () => {
    const s = store<Record<string, number>>({ a: 1, b: 1 });
    let runs = 0;
    s.subscribe(() => {
      runs++;
      void s.a;
    });
    s.a = 2;
    s.a = 3;
    const seen: unknown[] = [];
    const stop = follow(s, (state: any, previous: any) => {
      seen.push([{ ...state }, { ...previous }]);
    });
    const kept: any[] = [];
    follow(s, (state: any) => void kept.push(state));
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

  it("give the new state to a subscriber added while assign notifies", () => {
    const s = store<Record<string, string>>({});
    const seen: unknown[] = [];
    let added = false;
    s.subscribe(
      () => {
        if (added) return;
        added = true;
        follow(s, (state: any) => void seen.push({ ...state }));
      },
      { skipInitialCall: true },
    );
    assign(s, { a: "1", b: "2" });
    expect(seen[0]).toEqual({ a: "1", b: "2" });
  });

  it("still evaluate computed keys on each write", () => {
    const s = store<any>({ n: 1 });
    s.double = computed(() => s.n * 2);
    s.subscribe(() => void s.n);
    s.n = 5;
    expect(s.double).toBe(10);
  });
});
