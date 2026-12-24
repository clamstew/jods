import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, json, store } from "../index.dev";
import { batch } from "../batch";
import { history } from "../history";

let warn: any;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});
const hints = () =>
  warn.mock.calls
    .map((call: any[]) => call.join(" "))
    .filter((text: string) => text.includes("hold the same object"));

const plain = (s: any) => JSON.parse(JSON.stringify(s.getState()));
const make = (): any => store({ l: [{ id: 1, n: 1 }, { id: 2, n: 1 }], sel: null } as any);

describe("hint: the same object under two root keys", () => {
  it("names both places when json() keeps an old value, once", () => {
    const s = make();
    s.sel = { r: s.l[0] };
    json(s);
    expect(hints()).toEqual([]);
    s.l[0].n = 2;
    expect((json(s) as any).sel.r.n).toBe(1); // what the hint is about
    expect(hints()).toEqual([
      '[jods] "sel.r" and "l[0]" hold the same object. It was changed through "l", so json(), jods/persist and sync still have the old value in "sel". Keep its id in one of them instead.',
    ]);
    s.l[0].n = 3;
    json(s);
    expect(hints()).toHaveLength(1);
  });

  it("the object itself, the other way round, and for each store", () => {
    for (let i = 1; i < 3; i++) {
      const s = make();
      s.sel = s.l[0];
      json(s);
      s.sel.n = 2;
      json(s);
      expect(hints()).toHaveLength(i);
      expect(hints()[i - 1]).toContain('"l[0]" and "sel" hold');
    }
  });

  it("not hundreds for a store with a root key for each row", () => {
    const rows = Object.fromEntries(Array.from({ length: 50 }, (_, i) => ["r" + i, { n: 1 }]));
    const s: any = store({ ...rows, all: Object.values(rows) } as any);
    for (const key in rows) {
      json(s);
      s[key].n = 2;
    }
    json(s);
    expect(hints()).toHaveLength(3);
  });

  it("a row that was never read through the store", () => {
    const rows = [{ n: 1 }];
    const s: any = store({ rows, first: rows[0] });
    json(s);
    s.rows[0].n = 2;
    json(s);
    expect(hints()).toHaveLength(1);
  });

  it.each<[string, (s: any) => void]>([
    ["it is only read", (s) => ((s.sel = s.l[0]), json(s), s.l.push({ id: 3, n: 1 }))],
    ["another row changes", (s) => ((s.sel = s.l[0]), json(s), (s.l[1].n = 2))],
    ["it is twice under one key", (s) => (s.l.push(s.l[0]), json(s), (s.l[0].n = 2))],
    ["the row moved", (s) => (json(s), (s.sel = s.l.pop()), json(s), (s.sel.n = 2))],
    ["it is an id", (s) => ((s.sel = 1), json(s), (s.l[0].n = 2))],
    ["it is a copy", (s) => ((s.sel = { ...s.l[0] }), json(s), (s.l[0].n = 2))],
    ["json() was not called before", (s) => ((s.sel = s.l[0]), (s.l[0].n = 2))],
    ["the other key was replaced too", (s) => ((s.sel = s.l[0]), json(s), (s.sel.n = 2), (s.l = [...s.l]))],
    ["both keys were written", (s) => ((s.sel = s.l[0]), json(s), (s.l[0].n = 2), (s.sel.id = 9))],
    ["a part of it is replaced by an equal one", (s) => ((s.l[0].o = { m: 1 }), (s.sel = s.l[0]), json(s), (s.l[0].o = { m: 1 }))],
    ["it is in another store", (s) => ((s.sel = store({ a: { n: 1 } })), json(s), (s.sel.a.n = 2))],
  ])("nothing when %s", (_, change) => {
    const s = make();
    change(s);
    json(s);
    expect(JSON.parse(JSON.stringify(json(s)))).toEqual(plain(s));
    expect(hints()).toEqual([]);
  });

  it("nothing for undo, a batch that writes both, or a computed", () => {
    const s: any = store({ l: [{ id: 1, n: 1 }], id: 1 } as any);
    s.sel = computed(() => s.l.find((r: any) => r.id === s.id));
    const h = history(s);
    json(s);
    s.l[0].n = 2;
    json(s);
    h.undo();
    json(s);
    s.l[0].n = 3;
    json(s);
    batch(s, () => {
      s.other = s.l[0];
      s.l[0].n = 4;
    });
    json(s);
    expect(hints()).toEqual([]);
  });

  it("in random programs: never without an old value, and always at the first one", () => {
    let seed = 1;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let old = 0;
    for (let p = 0; p < 1500; p++) {
      const row = () => ({ n: rnd(3), o: { m: rnd(3) } });
      const s: any = store({ a: [row(), row()], b: { x: row() }, c: row() } as any);
      const pick = () => [s.a[rnd(s.a.length)], s.b.x, s.c, s.a[0].o ?? s.c][rnd(4)];
      const before = hints().length;
      for (let i = 0; i < 14; i++) {
        const v = rnd(9) + 3;
        const kind = rnd(7);
        if (kind < 3) pick().n = v;
        else if (kind === 3) (pick().o ?? {}).m = v;
        else if (kind === 4) [() => (s.b.x = pick()), () => (s.c = pick()), () => s.a.push(pick())][rnd(3)]();
        else if (kind === 5) s.a = plain(s).a;
        else if (s.a.length > 1) s.a.splice(rnd(s.a.length), 1);
        const wrong = JSON.stringify(json(s)) !== JSON.stringify(s.getState());
        if (hints().length > before || wrong) {
          expect([p, i, hints().length > before]).toEqual([p, i, wrong]);
          old++;
          break;
        }
      }
    }
    expect(old).toBeGreaterThan(100);
  });
});
