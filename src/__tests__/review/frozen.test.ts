import { describe, expect, it, vi } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";

// Immer and Apollo Client freeze what they give out, and so does Object.freeze() in an app. In a store everything can be changed
const deep = <T>(o: T): T => (Object.values(o as any).forEach((v) => v && typeof v === "object" && deep(v)), Object.freeze(o));

describe("frozen data in a store", () => {
  it("can be read and changed, wherever it comes in, and the original stays", () => {
    const user = deep({ name: "Ann", address: { city: "Bern" } }), rows = deep([{ id: "a", tags: ["x"] }, { id: "b", tags: [] as string[] }]);
    const s = store({ user, rows: [] as any[], more: [] as any[], open: { user: null as any } });
    s.rows = rows as any;
    s.more.push(rows[0]);
    s.open.user = user;
    s.user.address.city = "Rome";
    s.rows[0].tags.push("y");
    s.rows.push({ id: "c", tags: [] });
    s.more[0].id = "z";
    delete (s.open.user as any).name;
    expect(json(s)).toEqual({
      user: { name: "Ann", address: { city: "Rome" } },
      rows: [{ id: "a", tags: ["x", "y"] }, { id: "b", tags: [] }, { id: "c", tags: [] }],
      more: [{ id: "z", tags: ["x"] }],
      open: { user: { address: { city: "Bern" } } },
    });
    expect([user, rows]).toEqual([{ name: "Ann", address: { city: "Bern" } }, [{ id: "a", tags: ["x"] }, { id: "b", tags: [] }]]);
  });

  it("the store itself can begin with it", () => {
    const s = store(Object.freeze({ count: 0, box: Object.freeze({ n: 1 }) }) as { count: number; box: { n: number } });
    s.count++;
    s.box.n++;
    expect(json(s)).toEqual({ count: 1, box: { n: 2 } });
  });

  it("a key with only a setter keeps it, and there is no store of null", () => {
    let heard = 0;
    const s = store({ n: 1, set twice(v: number) { heard = v * 2; } });
    s.twice = 4;
    expect(heard).toBe(8);
    expect(() => store(null as any)).toThrow();
  });

  it("who reads it hears of the change, and undo takes it back", () => {
    const s = store({ rows: [] as { id: string; done: boolean }[] }), past = history(s), seen: string[] = [];
    onUpdate(s, () => seen.push(s.rows.map((row) => row.id + row.done).join()));
    s.rows = deep([{ id: "a", done: false }]) as any;
    flush();
    s.rows[0].done = true;
    flush();
    past.undo();
    flush();
    past.undo();
    flush();
    expect(seen).toEqual(["", "afalse", "atrue", "afalse", ""]);
  });

  it("the same object in two places stays one, also in a circle, and only what is frozen is copied", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {}); // a circle and NaN are not JSON
    const tag = Object.freeze({ name: "x" }), mine: any = { tag, list: [tag, 1, NaN] }, circle: any = { name: "c" };
    circle.self = circle;
    Object.freeze(circle);
    const s: any = store({ mine: null as any });
    s.mine = mine;
    s.mine.tag.name = "y";
    expect(s.mine.list[0].name).toBe("y");
    s.mine.more = 1;
    expect(mine.more).toBe(1); // not frozen: the store has this object itself
    expect(tag.name).toBe("x");
    s.mine = circle;
    s.mine.self.self.name = "d";
    expect([s.mine.name, circle.name]).toEqual(["d", "c"]);
  });

  it("random programs: with frozen values the same comes out as with plain ones", () => {
    for (let seed = 1; seed <= 400; seed++) {
      let n = seed;
      const pick = (most: number) => ((n = (n * 48271) % 2147483647), n % most);
      const value = (depth = 0): any =>
        pick(3) && depth < 3 ? (pick(2) ? Array.from({ length: pick(4) }, () => value(depth + 1)) : Object.fromEntries(["a", "b", "c"].slice(pick(3)).map((k) => [k, value(depth + 1)]))) : pick(9);
      /** Freezes all of it, or only some parts */
      const some = (v: any): any => {
        if (typeof v !== "object") return v;
        Object.values(v).forEach(some);
        return pick(2) ? Object.freeze(v) : v;
      };
      const first = value(), plain: any = { a: structuredClone(first), b: [] }, s: any = store(some({ a: first, b: [] })), log: any[] = [], past = history(s);
      let was = JSON.stringify(plain);
      const steps = [was];
      onUpdate(s, () => log.push(JSON.stringify(s)));
      for (let step = 0; step < 12; step++) {
        // The same place in both
        let at = [s, plain], k: any = ["a", "b"][pick(2)];
        for (let d = pick(4); d-- && typeof at[1][k] === "object"; ) {
          const inside = at.map((o) => o[k]), keys = Object.keys(inside[1]);
          if (!keys.length) break;
          at = inside;
          k = keys[pick(keys.length)];
        }
        const v = value(), copy = structuredClone(v), way = pick(4);
        if (way && Array.isArray(at[1][k])) [some(v), copy].forEach((x, i) => (way > 1 ? at[i][k].push(x) : at[i][k].splice(0, 1, x)));
        else if (at[1] !== plain && !way && !Array.isArray(at[1])) at.forEach((o) => delete o[k]);
        else [some(v), copy].forEach((x, i) => (at[i][k] = x));
        flush();
        const now = JSON.stringify(plain);
        expect(JSON.stringify(s), `seed ${seed}, step ${step}`).toBe(now);
        expect(log.at(-1), `seed ${seed}, step ${step}: the subscriber`).toBe(now);
        if (now !== was) steps.push((was = now));
      }
      for (const old of steps.reverse()) {
        // A value that was written again with the same content is a step too
        while (JSON.stringify(s) !== old && past.canUndo) past.undo();
        expect(JSON.stringify(s), `seed ${seed}: undo`).toBe(old);
      }
    }
  });
});
