import { describe, it, expect } from "vitest";
import { store } from "../../../core/store";
import { follow } from "../../helpers/follow";
import { flush, onUpdate } from "../../../index";
import { storeOf, subscribe } from "../../../core/store/engine";

describe("subscriber bookkeeping", () => {
  it("forgets a subscriber that unsubscribes itself and then reads", () => {
    const s: any = store({ a: 1, b: 2 });
    let stop: () => void = () => {};
    let runs = 0;
    stop = subscribe(storeOf(s), () => {
        runs++;
        stop();
        void s.a;
      }, true);
    s.b = 3;
    // A leftover dependency would keep the deleted key's old slot, and order.
    delete s.a;
    s.a = 9;
    flush();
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
    stop = subscribe(storeOf(s), sub, true);
    s.n = 1;
    subscribe(storeOf(s), sub, true);
    s.o.x = 1;
    flush();
    expect(runs).toBe(2);
  });

  it("reads the live nested value when two stores share an object", () => {
    const shared = { x: 0 };
    const a = store({ o: shared });
    const b = store({ p: shared });
    const seen: number[][] = [];
    onUpdate(b, () => {
      seen.push([b.p.x, a.o.x]);
    });
    a.o.x = 3;
    flush();
    expect(seen).toEqual([
      [0, 0],
      [3, 3],
    ]);
  });

  it("tracks new dependencies and drops old ones on every run", () => {
    const s = store({ pick: "a", a: { n: 1 }, b: { n: 2 } });
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(s.pick === "a" ? s.a.n : s.b.n);
      flush();
    });
    flush();
    s.b.n = 3;
    flush();
    s.pick = "b";
    flush();
    s.a.n = 4;
    flush();
    s.b.n = 5;
    flush();
    expect(seen).toEqual([1, 3, 5]);
  });

  it("keeps earlier snapshots unchanged by writes that nobody watched", () => {
    const s = store({ n: 0, o: { v: 0 } });
    s.n = 1;
    flush();
    s.n = 2;
    flush();
    const seen: [number, number][] = [];
    const stop = follow(s, (now: any, was: any) => {
      seen.push([now.n, was.n]);
      flush();
      void s.n;
      flush();
    });
    s.n = 3;
    flush();
    stop();
    flush();
    s.n = 4;
    flush();
    s.n = 5;
    flush();
    follow(s, (now: any, was: any) => {
      seen.push([now.n, was.n]);
      flush();
      void s.n;
      flush();
    }, { skipInitialCall: true });
    flush();
    s.n = 6;
    flush();
    expect(seen[1]).toEqual([3, 2]);
    expect(seen[2]).toEqual([6, 5]);
  });
});
