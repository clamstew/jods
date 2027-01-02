import { expect, it } from "vitest";
import { onUpdate, store, flush } from "../../index";
import { history } from "../../history";
import { storeOf, subscribe } from "../../core/store/engine";

const turn = () => Promise.resolve();

it("1: onUpdate page sees undo off and redo on after a later edit", async () => {
  const doc = store({ title: "a", text: "b" }), past = history(doc);
  const seen: any[] = [];
  onUpdate(doc, () => seen.push([doc.title, past.canUndo, past.canRedo]));
  doc.title = "a2";
  await turn();
  past.undo();
  await turn();
  doc.text = "b2";
  await turn();
  expect(seen.at(-1)).toEqual(["a", true, false]);
});

it("2: two histories of one store both tell their readers", async () => {
  const s = store({ n: 0 });
  const a = history(s), b = history(s);
  const seenA: boolean[] = [], seenB: boolean[] = [];
  onUpdate(s, () => seenA.push(a.canUndo));
  onUpdate(s, () => seenB.push(b.canUndo));
  s.n = 1;
  await turn();
  expect([a.canUndo, b.canUndo]).toEqual([true, true]);
  expect(seenA.at(-1)).toBe(true);
  expect(seenB.at(-1)).toBe(true);
});

it("3: a subscriber write during undo keeps redo", async () => {
  const s = store({ a: 0, changes: 0 }), h = history(s);
  let n = 0;
  onUpdate(s, () => {
    void s.a;
    s.changes = ++n;
  });
  s.a = 1;
  await turn();
  h.undo();
  await turn();
  expect(h.canRedo).toBe(true);
});

it("4: the same list from the server with a Date is no step", async () => {
  const due = new Date(0);
  const s: any = store({ rows: [{ title: "a", due }] });
  const h = history(s);
  s.rows = [{ title: "a", due: new Date(0) }];
  await turn();
  expect(h.canUndo).toBe(false);
});

it("5: a store taken out of the outer one does not step the outer history", async () => {
  const inner = store({ p: 0 });
  const outer = store({ inner });
  const h = history(outer);
  outer.inner = store({ p: 1 }) as any;
  await turn();
  const before = h.currentIndex;
  inner.p = 2;
  await turn();
  expect(h.currentIndex).toBe(before);
});

it("6: travelTo(0) tells subscribers once", async () => {
  const s = store({ n: 0 }), h = history(s);
  for (const n of [1, 2, 3, 4, 5]) {
    s.n = n;
    h.flush();
  }
  const seen: number[] = [];
  subscribe(storeOf(s), () => seen.push(s.n), true);
  h.travelTo(0);
  flush();
  expect(seen).toEqual([0]);
});
