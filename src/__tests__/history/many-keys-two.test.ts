// Only the keys that were written are compared. These were missed, or came too often
import { expect, it } from "vitest";
import { flush, store } from "../../index";
import { history } from "../../history";

it("a key that comes and goes in one turn is no step, and redo stays", () => {
  const s = store<any>({ n: 1, pending: {} }), h = history(s);
  s.n = 2;
  flush();
  h.undo();
  s.pending.x = true;
  expect(h.canUndo).toBe(true);
  delete s.pending.x;
  flush();
  expect([h.length, h.canUndo, h.canRedo]).toEqual([1, false, true]);
  h.redo();
  expect(s.n).toBe(2);
});

it("a row after the end of a list that is cut off again is no step", () => {
  const s = store({ list: [1, 2] }), h = history(s);
  s.list[2] = 3;
  s.list.length = 2;
  flush();
  expect(h.length).toBe(0);
});

it("a list that got shorter and is as long as before again", () => {
  const acts: ((list: any[]) => void)[] = [
    (list) => (list.length = 0, list.length = 3),
    (list) => (list.length = 1, list[2] = "c"),
  ];
  for (const act of acts) {
    const s = store({ cells: ["a", "b", "c"] }), h = history(s);
    act(s.cells);
    flush();
    expect(h.length).toBe(1);
    h.undo();
    expect([...s.cells]).toEqual(["a", "b", "c"]);
    h.redo();
    expect(1 in s.cells).toBe(false);
  }
});

it("undo with an empty place in the list", () => {
  const s = store({ cells: ["a", , "c"] as any[] }), h = history(s);
  s.cells[1] = "b";
  flush();
  h.undo();
  expect([s.cells.length, 1 in s.cells, s.cells[0]]).toEqual([3, false, "a"]);
});
