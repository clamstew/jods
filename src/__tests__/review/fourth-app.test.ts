import { describe, expect, it } from "vitest";
import { computed, store } from "../..";

// Found with a back office for a small shop, used by chance
describe("sort() in the store", () => {
  const rows = () => {
    const s = store({ rows: [] as any[] });
    for (const price of [3, 1, 2]) {
      s.rows.push({ id: `r${price}`, price });
      const row = s.rows.at(-1);
      row.gross = computed(() => row.price * 2);
    }
    return s;
  };

  it("compares rows by their computed values", () => {
    const s = rows();
    s.rows.sort((a, b) => a.gross - b.gross);
    expect(s.rows.map((r) => r.gross)).toEqual([2, 4, 6]);
  });

  it("gives the same rows to the function as the store does", () => {
    const s = rows();
    const rank = new Map(s.rows.map((r, i) => [r, -i]));
    s.rows.sort((a, b) => rank.get(a)! - rank.get(b)!);
    expect(s.rows.map((r) => r.id)).toEqual(["r2", "r1", "r3"]);
  });

  it("still sorts without a function", () => {
    const s = store({ tags: ["b", "a"] });
    s.tags.sort();
    expect([...s.tags]).toEqual(["a", "b"]);
  });
});
