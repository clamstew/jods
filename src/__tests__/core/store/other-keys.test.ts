// A write tells who read that key, and nobody who read only others of the same object.
import { describe, expect, it } from "vitest";
import { computed, store, flush, onUpdate } from "../../../index";
import { batch } from "../../../batch";
import { follow } from "../../helpers/follow";

describe("a write to a key that a subscriber did not read", () => {
  it("does not ask the computed values it read", () => {
    let asked = 0;
    const s: any = store({ a: 1, n: 0, o: { v: 1 } });
    s.twice = computed(() => (asked++, s.o.v * 2));
    const seen: number[] = [];
    onUpdate(s, () => void seen.push(s.twice));
    asked = 0;
    s.n++;
    s.a++;
    flush();
    expect([asked, seen]).toEqual([0, [2]]);
    s.o.v = 5;
    flush();
    expect(seen).toEqual([2, 10]);
  });

  it("a setter writes other keys: who read those hears of it", () => {
    const s: any = store({
      first: "Ada",
      last: "Byron",
      set name(text: string) {
        [this.first, this.last] = text.split(" ");
      },
      inside: {
        n: 1,
        set twice(v: number) {
          this.n = v / 2;
        },
      },
    });
    const seen: string[] = [], inside: number[] = [];
    onUpdate(s, () => void seen.push(s.last));
    onUpdate(s, () => void inside.push(s.inside.n));
    s.name = "Ada Lovelace";
    s.inside.twice = 8;
    flush();
    expect(seen).toEqual(["Byron", "Lovelace"]);
    expect(inside).toEqual([1, 4]);
  });

  it("a subscriber that writes another key does not hold back the first change", () => {
    const s = store({ a: 0, b: 0, c: 0 }), seen: number[][] = [];
    onUpdate(s, () => void (s.b = s.a));
    flush();
    onUpdate(s, () => void seen.push([s.a, s.c]));
    flush();
    s.a = 1;
    flush();
    s.c = 2;
    flush();
    expect(seen).toEqual([[0, 0], [1, 0], [1, 2]]);
  });

  it("in a batch, of all keys that were written there", () => {
    const s: any = store({ a: 1, b: 1, c: 1, list: [1, 2] });
    const runs = { a: 0, c: 0, keys: 0, list: 0 };
    onUpdate(s, () => void (s.a, runs.a++));
    onUpdate(s, () => void (s.c, runs.c++));
    onUpdate(s, () => void (Object.keys(s), runs.keys++));
    onUpdate(s, () => void (s.list.length, runs.list++));
    batch(s, () => {
      s.a = 2;
      s.b = 2;
    });
    flush();
    expect(runs).toMatchObject({ a: 2, c: 1, list: 1 });
    runs.keys = 1;
    batch(s, () => {
      s.d = 1;
      s.list[2] = 3;
    });
    flush();
    expect(runs).toEqual({ a: 2, c: 1, keys: 2, list: 2 });
  });
});

describe("an object that is in a list and under another key too", () => {
  const start = () => {
    const both = { v: 1 };
    return store<any>({ sel: both, n: 0, rows: [{ id: 1, o: both }] });
  };

  it("who reads only the list hears of a write through the other key", () => {
    const s = start(), seen: number[] = [];
    onUpdate(s, () => void seen.push(s.rows[0].o.v));
    s.sel.v = 2;
    flush();
    expect(seen).toEqual([1, 2]);
  });

  it("also next to subscribers of the whole store, before and after they stop", () => {
    const s = start(), seen: number[] = [], all: number[] = [];
    const stop = follow(s, (now: any) => void all.push(now.sel.v));
    s.sel.v = 2;
    flush();
    onUpdate(s, () => void seen.push(s.rows[0].o.v));
    flush();
    s.sel.v = 3;
    flush();
    stop();
    flush();
    s.sel.v = 4;
    flush();
    expect(seen).toEqual([2, 3, 4]);
    expect(all.at(-1)).toBe(3);
  });

  it("one that took the whole store, and now reads only the list", () => {
    const s = start(), seen: unknown[] = [];
    follow(s, (now: any) => void seen.push(s.n ? s.rows[0].o.v : now.sel.v));
    flush();
    s.n = 1;
    flush();
    s.sel.v = 2;
    flush();
    s.sel.v = 3;
    flush();
    expect(seen).toEqual([1, 1, 2, 3]);
  });

  it("one that writes there itself, in the run that read the list first", () => {
    const s = start(), seen: number[] = [];
    follow(s, (now: any) => {
      if (!s.n) return void now.sel;
      seen.push(s.rows[0].o.v);
      if (s.sel.v < 3) s.sel.v = 3;
    });
    s.n = 1;
    flush();
    expect(seen.at(-1)).toBe(3);
  });
});
