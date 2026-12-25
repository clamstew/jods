import { describe, it, expect } from "vitest";
import { batch, beginBatch, commitBatch } from "../../../batch/index";
import { store } from "../../../core/store";
import { computed } from "../../../computed";

/**
 * Notification cases that must match main after subscribe re-tracking (#107).
 */
describe("notification parity with main", () => {
  it("re-notifies after a subscriber clamps inside batch", () => {
    const s = store({ x: 0 });
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(s.x);
      if (s.x > 10) s.x = 10;
    });
    seen.length = 0;
    batch(s, () => {
      s.x = 20;
    });
    expect(seen).toEqual([20, 10]);
    expect(s.x).toBe(10);
  });

  it("re-runs a cross-store reader after a cascade and a later peer write", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const seen: string[] = [];
    a.subscribe(() => {
      seen.push(`${a.x}/${b.y}`);
    });
    a.subscribe(() => {
      b.y = a.x * 10;
    });
    seen.length = 0;
    a.x = 1;
    expect(seen).toEqual(["1/0", "1/10"]);
    b.y = 11;
    expect(seen).toEqual(["1/0", "1/10", "1/11"]);
  });

  it("re-notifies a subscriber on a that writes b.y while reading it", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const seen: string[] = [];
    a.subscribe(() => {
      seen.push(`${a.x}/${b.y}`);
      if (a.x === 1 && b.y !== 10) b.y = 10;
    });
    seen.length = 0;
    a.x = 1;
    expect(seen).toEqual(["1/0", "1/10"]);
    expect(b.y).toBe(10);
  });

  it("stops notifying after a subscriber drops a plain key", () => {
    const s = store({ mode: "a", a: 1, b: 1 });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      if (s.mode === "a") void s.a;
      else void s.b;
    });
    calls = 0;
    s.mode = "b";
    expect(calls).toBeGreaterThan(0);
    calls = 0;
    s.a = 2;
    expect(calls).toBe(0);
  });

  it("stops notifying after a subscriber drops a computed value", () => {
    const s = store({
      mode: "on" as "on" | "off",
      a: 1,
      dbl: computed(function (this: { a: number }) {
        return this.a * 2;
      }),
    });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      if (s.mode === "on") void s.dbl;
      else void s.mode;
    });
    calls = 0;
    s.mode = "off";
    expect(calls).toBeGreaterThan(0);
    calls = 0;
    s.a = 99;
    expect(calls).toBe(0);
  });

  it("notifies a second computed subscriber once", () => {
    const s = store({
      a: 1,
      b: 4,
      sum: computed(function (this: { a: number; b: number }) {
        return this.a + this.b;
      }),
    });
    const first: number[] = [];
    const second: number[] = [];
    s.subscribe(() => {
      first.push(s.sum as number);
    });
    s.subscribe(() => {
      second.push(s.sum as number);
    });
    first.length = 0;
    second.length = 0;
    s.a = 4;
    expect(first).toEqual([8]);
    expect(second).toEqual([8]);
  });

  it("cross-store batch plain writes keep later cur/prev snapshots", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0, z: 0 });
    const seen: Array<{ cur: { y: number; z: number }; prev: { y: number; z: number } }> =
      [];
    b.subscribe((cur, prev) => {
      seen.push({
        cur: { y: cur.y, z: cur.z },
        prev: { y: prev!.y, z: prev!.z },
      });
    });
    batch(a, () => {
      b.y = 1;
      b.z = 2;
    });
    seen.length = 0;
    b.y = 3;
    expect(seen).toEqual([{ cur: { y: 3, z: 2 }, prev: { y: 1, z: 2 } }]);
  });

  it("cross-store batch plain deletes keep later cur/prev snapshots", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0, z: 0 });
    const seen: Array<{ cur: Record<string, number>; prev: Record<string, number> }> =
      [];
    b.subscribe((cur, prev) => {
      seen.push({ cur: { ...cur }, prev: { ...prev } });
    });
    batch(a, () => {
      delete (b as { z?: number }).z;
    });
    seen.length = 0;
    b.y = 3;
    expect(seen).toEqual([{ cur: { y: 3 }, prev: { y: 0 } }]);
  });

  it("keeps later snapshots after a subscriber clamps during batch flush", () => {
    const s = store({ x: 0, y: 0 });
    const seen: Array<{ cur: { x: number; y: number }; prev: { x: number; y: number } }> =
      [];
    s.subscribe((cur, prev) => {
      seen.push({
        cur: { x: cur.x, y: cur.y },
        prev: { x: prev!.x, y: prev!.y },
      });
      if (cur.x > 10) s.x = 10;
    });
    batch(s, () => {
      s.x = 20;
    });
    seen.length = 0;
    s.y = 1;
    expect(seen).toEqual([{ cur: { x: 10, y: 1 }, prev: { x: 10, y: 0 } }]);
  });

  it("keeps later snapshots after a subscriber sets another key during batch flush", () => {
    const s = store({ x: 0, y: 0, b: 0 });
    const seen: Array<{
      cur: { x: number; y: number; b: number };
      prev: { x: number; y: number; b: number };
    }> = [];
    let once = true;
    s.subscribe((cur, prev) => {
      seen.push({
        cur: { x: cur.x, y: cur.y, b: cur.b },
        prev: { x: prev!.x, y: prev!.y, b: prev!.b },
      });
      if (once && cur.x === 20) {
        once = false;
        s.b = 1;
      }
    });
    batch(s, () => {
      s.x = 20;
    });
    seen.length = 0;
    s.y = 1;
    expect(seen).toEqual([
      { cur: { x: 20, y: 1, b: 1 }, prev: { x: 20, y: 0, b: 1 } },
    ]);
  });

  it("keeps later snapshots after a subscriber deletes during batch flush", () => {
    const s = store({ x: 0, y: 0, z: 1 });
    const seen: Array<{ cur: Record<string, number>; prev: Record<string, number> }> =
      [];
    let once = true;
    s.subscribe((cur, prev) => {
      seen.push({ cur: { ...cur }, prev: { ...prev } });
      if (once && cur.x === 20) {
        once = false;
        delete (s as { z?: number }).z;
      }
    });
    batch(s, () => {
      s.x = 20;
    });
    seen.length = 0;
    s.y = 1;
    expect(seen).toEqual([{ cur: { x: 20, y: 1 }, prev: { x: 20, y: 0 } }]);
  });

  it("delivers nested write snapshots from a subscriber during batch flush", () => {
    const s = store({ x: 0, y: 0, obj: { n: 0 } });
    const seen: Array<{
      cur: { x: number; n: number };
      prev: { x: number; n: number };
    }> = [];
    let once = true;
    s.subscribe((cur, prev) => {
      seen.push({
        cur: { x: cur.x, n: cur.obj.n },
        prev: { x: prev!.x, n: prev!.obj.n },
      });
      if (once && cur.x === 20) {
        once = false;
        s.obj.n = 2;
      }
    });
    seen.length = 0;
    batch(s, () => {
      s.x = 20;
    });
    expect(seen).toEqual([
      { cur: { x: 20, n: 0 }, prev: { x: 0, n: 0 } },
      { cur: { x: 20, n: 2 }, prev: { x: 20, n: 0 } }, // in 4.7 `prev` had the new value here
    ]);
    expect(s.obj.n).toBe(2);
  });

  it("keeps later snapshots after a nested write following a batch-flush clamp", () => {
    const s = store({ x: 0, obj: { n: 0 } });
    const seen: Array<{
      cur: { x: number; obj: { n: number } };
      prev: { x: number; obj: { n: number } };
    }> = [];
    s.subscribe((cur, prev) => {
      seen.push({
        cur: { x: cur.x, obj: { n: cur.obj.n } },
        prev: { x: prev!.x, obj: { n: prev!.obj.n } },
      });
      if (cur.x > 10) s.x = 10;
    });
    batch(s, () => {
      s.x = 20;
    });
    seen.length = 0;
    s.obj.n = 1;
    expect(seen).toEqual([
      { cur: { x: 10, obj: { n: 1 } }, prev: { x: 10, obj: { n: 1 } } },
    ]);
  });

  it("keeps later snapshots after a subscriber clamps during commitBatch flush", () => {
    const s = store({ x: 0, y: 0 });
    const seen: Array<{ cur: { x: number; y: number }; prev: { x: number; y: number } }> =
      [];
    s.subscribe((cur, prev) => {
      seen.push({
        cur: { x: cur.x, y: cur.y },
        prev: { x: prev!.x, y: prev!.y },
      });
      if (cur.x > 10) s.x = 10;
    });
    beginBatch(s);
    s.x = 20;
    commitBatch();
    seen.length = 0;
    s.y = 1;
    expect(seen).toEqual([{ cur: { x: 10, y: 1 }, prev: { x: 10, y: 0 } }]);
  });

  it("notifies a computed-only subscriber once from batch(store, fn)", () => {
    const s = store({
      a: 1,
      b: 4,
      sum: computed(function (this: { a: number; b: number }) {
        return this.a + this.b;
      }),
    });
    let n = 0;
    let last: number | undefined;
    s.subscribe(() => {
      last = s.sum as number;
      n++;
    });
    n = 0;
    batch(s, () => {
      s.a = 4;
    });
    expect(n).toBe(1);
    expect(last).toBe(8);
  });
});
