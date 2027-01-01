// One row in two stores: the same object, and both hear of it
import { expect, it } from "vitest";
import { history } from "../../history";
import { computed, flush, json, onUpdate, store } from "../../index";

const world = () => {
  const a: any = store({ rows: [{ id: 1, t: "old", tags: [] as any[] }, { id: 2, t: "two", tags: [] }] }), ui: any = store({ sel: null, list: [] as any[] });
  return { a, ui };
};
it("is the same object in both", () => {
  const { a, ui } = world();
  ui.sel = a.rows[0];
  expect(ui.sel === a.rows[0]).toBe(true);
  expect(a.rows.map((r: any) => r === ui.sel)).toEqual([true, false]);
  expect(a.rows.find((r: any) => r === ui.sel)).toBe(a.rows[0]);
});
it("who reads it in the one hears of a write in the other, both ways and further inside", () => {
  const { a, ui } = world(), seen: any[] = [[], [], [], []];
  ui.sel = a.rows[0];
  ui.list.push(a.rows[1]);
  onUpdate(ui, () => void seen[0].push(ui.sel.t + ui.sel.tags.length));
  onUpdate(a, () => void seen[1].push(a.rows[0].t + a.rows[0].tags.length));
  onUpdate(ui, () => void seen[2].push(json(ui).list[0].t));
  onUpdate(a, () => void seen[3].push(json(a).rows[1].t));
  a.rows[0].t = "new"; flush();
  ui.sel.tags.push("x"); flush();
  a.rows[0].tags = ["y", "z", { deep: 1 }]; flush();
  ui.list[0].t = "by ui"; flush();
  a.rows[1].t = "by a"; flush();
  expect(seen[0]).toEqual(["old0", "new0", "new1", "new3"]);
  expect(seen[1]).toEqual(["old0", "new0", "new1", "new3"]);
  expect(seen[2].at(-1)).toBe("by a");
  expect(seen[3].at(-1)).toBe("by a");
  let deep: any;
  onUpdate(ui, () => void (deep = ui.sel.tags[2].deep));
  a.rows[0].tags[2].deep = 2; flush();
  expect(deep).toBe(2);
});
it("undo of each store takes back what was changed in the row, also through the other", () => {
  const { a, ui } = world(), h = history(a);
  ui.sel = a.rows[0]; flush();
  expect(h.canUndo).toBe(false);
  ui.sel.t = "by ui"; flush();
  expect(h.canUndo).toBe(true);
  h.undo(); flush();
  expect([a.rows[0].t, ui.sel.t]).toEqual(["old", "old"]);
  const { a: b, ui: vi } = world(), g = history(vi);
  vi.sel = b.rows[0]; flush();
  b.rows[0].t = "by b"; flush();
  g.undo(); flush();
  expect([b.rows[0].t, vi.sel?.t]).toEqual(["old", "old"]);
});
it("a card that moves to another store belongs there: the first one makes no step of it", () => {
  const { a, ui } = world(), h = history(a), g = history(ui);
  const [card] = a.rows.splice(0, 1);
  ui.list.push(card); flush();
  expect([h.currentIndex, g.currentIndex]).toEqual([1, 1]);
  ui.list[0].t = "moved"; flush();
  card.tags.push("x"); flush();
  expect([h.currentIndex, g.currentIndex]).toEqual([1, 3]);
  g.undo(); g.undo(); flush();
  expect(json(ui).list).toEqual([{ id: 1, t: "old", tags: [] }]);
});
it("one that has left a store does not wake who reads other things there", () => {
  const { a, ui } = world();
  let runs = 0;
  onUpdate(ui, () => void (ui.sel, runs++));
  ui.sel = a.rows[0]; flush();
  ui.sel = null; flush();
  const was = runs;
  a.rows[0].t = "x"; flush();
  expect(runs).toBe(was);
});
it("a computed value of a row works in both", () => {
  const { a, ui } = world();
  a.rows[0].loud = computed(() => a.rows[0].t.toUpperCase());
  ui.sel = a.rows[0];
  let seen;
  onUpdate(ui, () => void (seen = ui.sel.loud));
  a.rows[0].t = "new"; flush();
  expect(seen).toBe("NEW");
});
