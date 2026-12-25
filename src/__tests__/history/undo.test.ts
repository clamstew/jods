import { expect, it, vi } from "vitest";
import { store } from "../../index";
import { history } from "../../history";
import { createTestHistory } from "../../history/test-adapter";

const setup = () => {
  const counter = store({ count: 0 });
  const counterHistory = history(counter);
  counter.count = 1;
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
  expect([note.text, noteHistory.entries.length]).toEqual(["", 2]);
  noteHistory.destroy();
});

it("they go through an overridden travelTo(), and only for a step that exists", () => {
  const { counterHistory } = setup();
  const travelTo = vi.spyOn(counterHistory, "travelTo");
  counterHistory.redo();
  counterHistory.undo();
  counterHistory.undo();
  counterHistory.undo();
  expect(travelTo.mock.calls).toEqual([[1], [0]]);
});

it("undo() works on the history of the test adapter", () => {
  const print = vi.spyOn(console, "log").mockImplementation(() => {});
  const counter = store({ count: 0 });
  const counterHistory = createTestHistory(counter);
  counter.count = 1;
  counter.count = 2;
  counterHistory.undo();
  counterHistory.undo();
  expect(counter.count).toBe(0);
  print.mockRestore();
});

it("the names from before 4.6 are gone", () => {
  for (const name of ["back", "forward", "canBack", "canForward"]) expect(name in setup().counterHistory).toBe(false);
});
