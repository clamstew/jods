import { describe, it, expect } from "vitest";
import { json } from "../../json";
import { store } from "../../core/store";
import { computed } from "../../computed";

const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: i, n: 0, tags: ["a"] }));

describe("json() structural sharing", () => {
  it("reuses untouched rows after a nested write", () => {
    const s = store({ rows: rows(3) });
    const a = json(s);
    s.rows[1].n = 5;
    const b = json(s);
    expect(b).toEqual({
      rows: [
        { id: 0, n: 0, tags: ["a"] },
        { id: 1, n: 5, tags: ["a"] },
        { id: 2, n: 0, tags: ["a"] },
      ],
    });
    expect(a.rows[1].n).toBe(0);
    expect(b.rows).not.toBe(a.rows);
    expect(b.rows[0]).toBe(a.rows[0]);
    expect(b.rows[2]).toBe(a.rows[2]);
    expect(b.rows[1].tags).toBe(a.rows[1].tags);
  });

  it("never returns live state", () => {
    const s = store({ rows: rows(2) });
    const raw = (v: any) => v.__raw ?? v;
    const a = json(s);
    s.rows.push({ id: 9, n: 9, tags: [] });
    const b = json(s);
    b.rows.forEach((row, i) => expect(row).not.toBe(raw(s.rows[i])));
    expect(a.rows).toHaveLength(2);
  });

  it.each([
    ["added undefined key", (o: any) => (o.x = undefined), { a: 1, b: 2, x: undefined }],
    ["deleted key", (o: any) => delete o.b, { a: 1 }],
    ["swapped key", (o: any) => { delete o.b; o.c = undefined; }, { a: 1, c: undefined }],
    ["NaN", (o: any) => (o.a = NaN), { a: NaN, b: 2 }],
    ["negative zero", (o: any) => (o.a = -0), { a: -0, b: 2 }],
    ["object to array", (o: any) => (o.a = []), { a: [], b: 2 }],
  ])("sees a change: %s", (_name, change, want) => {
    const s: any = store({ list: [{ a: 1, b: 2 } as any, { a: 1, b: 2 }] });
    json(s);
    change(s.list[0]);
    s.list[1].a = 5;
    expect(json(s).list[0]).toStrictEqual(want);
  });

  it("follows key order after a key is deleted and added again", () => {
    const s: any = store({ list: [{ a: 1, b: 2 }] });
    json(s);
    delete s.list[0].a;
    s.list[0].a = 1;
    expect(Object.keys(json(s).list[0])).toEqual(["b", "a"]);
  });

  it("recomputes a nested computed next to reused rows", () => {
    const s: any = store({ n: 1, list: [{ v: 1 }, { v: 2 }] });
    s.list[0].double = computed(() => s.n * 2);
    expect(json(s).list[0].double).toBe(2);
    s.list[1].v = 3;
    s.n = 4;
    expect(json(s).list).toEqual([{ v: 1, double: 8 }, { v: 3 }]);
  });

  it("stays fast on cyclic and heavily shared data", () => {
    const root: any = { v: 0, kids: [] };
    for (let i = 0; i < 300; i++) root.kids.push({ parent: root, i });
    let dag: any = { v: 0 };
    for (let i = 0; i < 40; i++) dag = { l: dag, r: dag };
    const s: any = store({ root, dag });
    json(s);
    const start = performance.now();
    s.root.v = 1;
    s.dag.x = 1;
    const out = json(s);
    expect(performance.now() - start).toBeLessThan(2000);
    expect(out.root.v).toBe(1);
    expect(out.root.kids[7].parent).toBe(out.root);
    expect(out.dag.x).toBe(1);
    expect(out.dag.l).toBe(out.dag.r);
  });
});
