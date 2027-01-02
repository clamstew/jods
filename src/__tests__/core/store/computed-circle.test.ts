import { describe, expect, it } from "vitest";
import { computed, json, store, flush, onUpdate } from "../../..";

// json() inside of a computed value asks every computed value of the store, also those that read this one.
describe("computed values that read each other", () => {
  const make = () => {
    const s: any = store({
      n: 1,
      ca: computed(() => (json(s) as any).n),
      cb: computed(() => s.ca),
      cc: computed(() => [s.cb, s.ca].join()),
    });
    return s;
  };

  it.each([[["ca", "cb", "cc"]], [["cc", "cb", "ca"]], [["cb", "cc", "ca"]]])("are right in the order %j", (keys) => {
    const s = make();
    for (const n of [1, 2, 3]) {
      s.n = n;
      expect(keys.map((k: string) => String(s[k])).sort()).toEqual([`${n}`, `${n}`, `${n},${n}`]);
    }
  });

  it("a subscriber hears of each of them once", () => {
    const s = make();
    const seen: unknown[] = [];
    onUpdate(s, () => void seen.push([s.cb, s.cc]));
    flush();
    s.n = 2;
    flush();
    s.n = 3;
    flush();
    expect(seen).toEqual([[1, "1,1"], [2, "2,2"], [3, "3,3"]]);
  });

  it("json() of the store shows them", () => {
    const s = make();
    expect(json(s)).toEqual({ n: 1, ca: 1, cb: 1, cc: "1,1" });
    s.n = 2;
    expect(json(s)).toEqual({ n: 2, ca: 2, cb: 2, cc: "2,2" });
  });

  it("a true circle ends, and is asked again after a write", () => {
    const s: any = store({ n: 1, a: computed(() => (s.b || 0) + s.n), b: computed(() => (s.a || 0) + s.n) });
    let runs = 0;
    onUpdate(s, () => {
      runs++;
      void [s.a, s.b];
    });
    expect(typeof s.a).toBe("number");
    s.n = 5;
    flush();
    expect(runs).toBe(2);
    expect(typeof s.b).toBe("number");
  });

  it("many of them that all read each other take no longer than usual", () => {
    let runs = 0;
    const s: any = store({ n: 1 });
    for (let i = 0; i < 12; i++) s["c" + i] = computed(() => (runs++, (json(s) as any).n + i));
    expect(s.c3).toBe(4);
    expect(runs).toBeLessThan(200);
  });
});
