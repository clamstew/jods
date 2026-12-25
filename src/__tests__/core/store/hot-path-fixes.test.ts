import { describe, it, expect } from "vitest";
import { store } from "../../../core/store";
import { follow } from "../../helpers/follow";

describe("subscriber bookkeeping", () => {
  it("forgets a subscriber that unsubscribes itself and then reads", () => {
    const s: any = store({ a: 1, b: 2 });
    let stop: () => void = () => {};
    let runs = 0;
    stop = s.subscribe(
      () => {
        runs++;
        stop();
        void s.a;
      },
      { skipInitialCall: true }
    );
    s.b = 3;
    // A leftover dependency would keep the deleted key's old slot, and order.
    delete s.a;
    s.a = 9;
    expect(Object.keys(s)).toEqual(["b", "a"]);
    expect(runs).toBe(1);
  });

  it("runs once per write after a subscriber stops itself and is added again", () => {
    const s: any = store({ o: { x: 3 }, n: 0 });
    let runs = 0;
    let stop: () => void = () => {};
    const sub = () => {
      if (++runs === 1) stop();
      void s.o.x;
    };
    stop = s.subscribe(sub, { skipInitialCall: true });
    s.n = 1;
    s.subscribe(sub, { skipInitialCall: true });
    s.o.x = 1;
    expect(runs).toBe(2);
  });

  it("reads the live nested value when two stores share an object", () => {
    const shared = { x: 0 };
    const a = store({ o: shared });
    const b = store({ p: shared });
    const seen: number[][] = [];
    b.subscribe(() => {
      seen.push([b.p.x, a.o.x]);
    });
    a.o.x = 3;
    expect(seen).toEqual([
      [0, 0],
      [3, 3],
    ]);
  });

  it("tracks new dependencies and drops old ones on every run", () => {
    const s = store({ pick: "a", a: { n: 1 }, b: { n: 2 } });
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(s.pick === "a" ? s.a.n : s.b.n);
    });
    s.b.n = 3;
    s.pick = "b";
    s.a.n = 4;
    s.b.n = 5;
    expect(seen).toEqual([1, 3, 5]);
  });

  it("keeps earlier snapshots unchanged by writes that nobody watched", () => {
    const s = store({ n: 0, o: { v: 0 } });
    s.n = 1;
    s.n = 2;
    const seen: [number, number][] = [];
    const stop = follow(s, (now: any, was: any) => {
      seen.push([now.n, was.n]);
      void s.n;
    });
    s.n = 3;
    stop();
    s.n = 4;
    s.n = 5;
    follow(s, (now: any, was: any) => {
      seen.push([now.n, was.n]);
      void s.n;
    }, { skipInitialCall: true });
    s.n = 6;
    expect(seen[1]).toEqual([3, 2]);
    expect(seen[2]).toEqual([6, 5]);
  });
});
