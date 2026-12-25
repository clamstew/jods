import { expect, it } from "vitest";
import { onUpdate, store } from "../../index";
import { batch } from "../../batch";
import { history, type History } from "../../history";
import { assign } from "../../core/store/engine";

/** Writes 1, 2 and 9. A subscriber that reads `n` calls `act` when it sees the 9. */
const at9 = (act: (h: History<{ n: number }>) => void) => {
  const s = store({ n: 0 }), h = history(s);
  let once = true;
  onUpdate(s, () => {
    if (s.n < 9 || !once) return;
    once = false;
    act(h);
  });
  for (const n of [1, 2, 9]) s.n = n;
  return [s.n, h.getEntries().map((e) => e.state.n), h.getCurrentIndex()];
};

it("undo() in a subscriber takes back the write that it hears of", () => {
  expect(at9((h) => h.undo())).toEqual([2, [0, 1, 2, 9], 2]);
  expect(at9((h) => h.canUndo && h.undo())).toEqual([2, [0, 1, 2, 9], 2]);
});

it("clear() in a subscriber keeps the write that it hears of, and nothing else", () => {
  expect(at9((h) => h.clear())).toEqual([9, [9], 0]);
});

it("undo() of the first write works in a subscriber too", () => {
  const s = store({ n: 0 }), h = history(s);
  onUpdate(s, () => void (s.n > 5 && h.undo()));
  s.n = 9;
  expect([s.n, h.canUndo, h.canRedo]).toEqual([0, false, true]);
});

it("a write by a reader of canUndo, while undo() runs in a batch(), is a step", () => {
  const s = store({ n: 0, note: "" }), h = history(s), seen = store({ n: 0 });
  s.n = 1;
  seen.subscribe(() => void (h.canUndo || (s.note = "at the start")));
  batch(s, () => h.undo());
  expect([s.n, s.note, h.getEntries().map((e) => e.state.note)]).toEqual([0, "at the start", ["", "at the start"]]);
  h.undo();
  expect([s.n, s.note]).toEqual([0, ""]);
});

it("undo() leaves a `set` alone when its value is right already", () => {
  const s = store({
    a: 1,
    edits: 0,
    get half() {
      return this.a / 2;
    },
    set half(to: number) {
      this.a = to * 2;
      this.edits++;
    },
    get fixed() {
      return 0;
    },
    set fixed(_: number) {
      throw new Error("not this one");
    },
    last: "old",
  }), h = history(s);
  s.a = 4;
  s.last = "new";
  h.undo();
  h.undo();
  expect([s.a, s.half, s.edits, s.last]).toEqual([1, 0.5, 0, "old"]);
});

it("assign() writes what is different, and calls a `set` for it", () => {
  const seen: unknown[] = [];
  const s = store({
    a: 1,
    get b() {
      return 5;
    },
    set b(to: number) {
      seen.push(to);
    },
  });
  assign(s, { a: 1, b: 5 });
  assign(s, { b: 6 });
  expect(seen).toEqual([6]);
});
