import { expect, it } from "vitest";
import { onUpdate, store, flush as jodsFlush } from "../../index";
import { batch } from "../../batch";
import { history, type History } from "../../history";
import { printed } from "../../test/engineTestUtils";

/** Writes 1, 2 and 9 as separate turns. A subscriber that reads `n` calls `act` when it sees the 9. */
const at9 = (act: (h: History<{ n: number }>) => void) => {
  const s = store({ n: 0 }), h = history(s);
  let once = true;
  onUpdate(s, () => {
    if (s.n < 9 || !once) return;
    once = false;
    act(h);
  });
  for (const n of [1, 2, 9]) {
    s.n = n;
    jodsFlush();
    h.flush();
  }
  return [s.n, h.currentIndex, h.canUndo];
};

it("undo() in a subscriber takes back the write that it hears of", () => {
  expect(at9((h) => h.undo())).toEqual([2, 2, true]);
  expect(at9((h) => h.canUndo && h.undo())).toEqual([2, 2, true]);
});

it("clear() in a subscriber keeps the write that it hears of, and nothing else", () => {
  expect(at9((h) => h.clear())).toEqual([9, 0, false]);
});

it("undo() of the first write works in a subscriber too", () => {
  const s = store({ n: 0 }), h = history(s);
  onUpdate(s, () => void (s.n > 5 && h.undo()));
  s.n = 9;
  jodsFlush();
  expect([s.n, h.canUndo, h.canRedo]).toEqual([0, false, true]);
});

it("a write by a reader of canUndo, while undo() runs in a batch(), keeps redo", () => {
  const s = store({ n: 0, note: "" }), h = history(s), seen = store({ n: 0 });
  s.n = 1;
  const stop = onUpdate(seen, () => void (h.canUndo || (s.note = "at the start")));
  batch(s, () => h.undo());
  jodsFlush();
  expect([s.n, s.note, h.canRedo]).toEqual([0, "at the start", true]);
  stop();
  h.redo();
  jodsFlush();
  expect(s.n).toBe(1);
});

it("canUndo is right after a batch() in which someone read it", () => {
  const s = store({ a: 0 }), other = store({ x: 0 }), h = history(s), seen: boolean[] = [];
  onUpdate(s, () => void seen.push(h.canUndo));
  onUpdate(other, () => void (other.x, h.canUndo));
  batch(s, () => {
    s.a = 1;
    other.x = 1;
    expect(h.canUndo).toBe(true);
    s.a = 2;
  });
  expect([h.canUndo, h.currentIndex, seen.at(-1)]).toEqual([true, 1, true]);
  h.undo();
  expect([s.a, h.canUndo, seen.at(-1)]).toEqual([0, false, false]);
});

it("a batch() that writes only a store inside is a step of its own", () => {
  for (const flush of [false, true]) {
    const inner = store({ p: 0 }), s = store({ a: 0, inner }), h = history(s);
    batch(s, () => {
      s.inner.p = 1;
      s.inner.p = 2;
    });
    if (flush) h.flush();
    else h.flush();
    s.a = 1;
    jodsFlush();
    expect(h.currentIndex).toBe(2);
    h.undo();
    jodsFlush();
    expect([s.a, s.inner.p]).toEqual([0, 2]);
  }
});

it("what a subscriber writes from canUndo belongs to the step, also after a batch() in which it was read", () => {
  for (const inBatch of [false, true]) {
    const s = store({ a: 0, can: false }), h = history(s);
    onUpdate(s, () => {
      void s.a;
      if (inBatch) s.can = h.canUndo;
      else batch(s, () => void (s.can = h.canUndo));
    });
    batch(s, () => {
      s.a = 1;
      if (inBatch) void h.canUndo;
    });
    jodsFlush();
    expect([s.can, h.currentIndex]).toEqual([true, 1]);
    h.undo();
    jodsFlush();
    expect([s.a, s.can]).toEqual([0, false]);
  }
});

it("a reader of canUndo that throws after a batch() costs no undo step", () => {
  const s = store({ a: 0 }), h = history(s);
  let once = true;
  onUpdate(s, () => {
    if (once && h.canUndo && s.a === 1) {
      once = false;
      throw new Error("ui");
    }
  });
  expect(printed(() =>
    batch(s, () => {
      s.a = 1;
      void h.canUndo;
    })
  )).toContain("ui");
  h.flush();
  s.a = 2;
  h.undo();
  expect(s.a).toBe(1);
  h.undo();
  expect(s.a).toBe(0);
});
