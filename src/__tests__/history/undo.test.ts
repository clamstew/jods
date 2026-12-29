import { expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { history } from "../../history";
import { createTestHistory } from "../../history/test-adapter";

const setup = () => {
  const counter = store({ count: 0 });
  const counterHistory = history(counter);
  counter.count = 1;
  counterHistory.flush();
  counter.count = 2;
  return { counter, counterHistory };
};

it("undo() and redo() take one step, and do nothing at the ends", () => {
  const { counter, counterHistory } = setup();
  const can = () => [counter.count, counterHistory.canUndo, counterHistory.canRedo];
  expect(can()).toEqual([2, true, false]);
  counterHistory.undo();
  expect(can()).toEqual([1, true, true]);
  counterHistory.undo();
  counterHistory.undo();
  expect(can()).toEqual([0, false, true]);
  counterHistory.redo();
  counterHistory.redo();
  counterHistory.redo();
  expect(can()).toEqual([2, true, false]);
});

it("undo() records the open throttleMs step first", () => {
  const note = store({ text: "" });
  const noteHistory = history(note, { throttleMs: 1000 });
  note.text = "a";
  noteHistory.undo();
  flush();
  expect([note.text, noteHistory.canRedo]).toEqual(["", true]);
  noteHistory.destroy();
});

it("undo() and redo() move one step, and do nothing at the ends", () => {
  const { counter, counterHistory } = setup();
  counterHistory.redo();
  expect(counter.count).toBe(2);
  counterHistory.undo();
  counterHistory.undo();
  counterHistory.undo();
  expect(counter.count).toBe(0);
});

it("undo() works on the history of the test adapter", () => {
  const print = vi.spyOn(console, "log").mockImplementation(() => {});
  const counter = store({ count: 0 });
  const counterHistory = createTestHistory(counter);
  counter.count = 1;
  counterHistory.flush();
  counter.count = 2;
  counterHistory.undo();
  counterHistory.undo();
  expect(counter.count).toBe(0);
  print.mockRestore();
});

it("the names from before 4.6 are gone", () => {
  for (const name of ["back", "forward", "canBack", "canForward"]) expect(name in setup().counterHistory).toBe(false);
});
