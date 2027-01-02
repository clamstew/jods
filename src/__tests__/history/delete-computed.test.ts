/** Regression: undo then redo across a delete must not bring the key back (#649). */
import { expect, it } from "vitest";
import { computed, store, flush } from "../../index";
import { history } from "../../history";

it("undo then redo across deleting a computed leaves the key deleted", () => {
  const s: any = store({ count: 0 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);
  h.flush();
  s.count = 1;
  h.flush();
  delete s.dbl;
  h.flush();
  flush();
  expect("dbl" in s).toBe(false);
  expect(s.dbl).toBeUndefined();
  h.undo();
  h.redo();
  flush();
  expect("dbl" in s).toBe(false);
  expect(s.dbl).toBeUndefined();
  expect(s.count).toBe(1);
});

it("delete then undo restores the computed", () => {
  const s: any = store({ count: 0 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);
  h.flush();
  s.count = 1;
  h.flush();
  delete s.dbl;
  h.flush();
  h.undo();
  flush();
  expect("dbl" in s).toBe(true);
  expect(s.dbl).toBe(2);
  s.count = 3;
  flush();
  expect(s.dbl).toBe(6);
});

it("undo then redo across deleting a method leaves the key deleted", () => {
  const s: any = store({ n: 0, save: () => 1 });
  const h = history(s);
  s.n = 1;
  h.flush();
  delete s.save;
  h.flush();
  flush();
  expect("save" in s).toBe(false);
  h.undo();
  flush();
  expect(typeof s.save).toBe("function");
  h.redo();
  flush();
  expect("save" in s).toBe(false);
});

it("undo then redo across deleting a non-computed key leaves the key deleted", () => {
  const s: any = store({ extra: 1, n: 0 });
  const h = history(s);
  s.n = 1;
  h.flush();
  delete s.extra;
  h.flush();
  flush();
  expect("extra" in s).toBe(false);
  h.undo();
  flush();
  expect(s.extra).toBe(1);
  h.redo();
  flush();
  expect("extra" in s).toBe(false);
  expect(s.extra).toBeUndefined();
  expect(s.n).toBe(1);
});

it("travelTo forward past deleting a computed leaves the key deleted", () => {
  const s: any = store({ count: 0 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);
  h.flush();
  s.count = 1;
  h.flush();
  delete s.dbl;
  h.flush();
  h.travelTo(1);
  flush();
  expect(s.dbl).toBe(2);
  h.travelTo(2);
  flush();
  expect("dbl" in s).toBe(false);
  expect(s.dbl).toBeUndefined();
});

it("double undo restores a deleted computed", () => {
  const s: any = store({ count: 0 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);
  h.flush();
  s.count = 1;
  h.flush();
  delete s.dbl;
  h.flush();
  h.undo();
  h.undo();
  flush();
  expect("dbl" in s).toBe(true);
  expect(s.dbl).toBe(0);
});

it("redo keeps a computed added after undo", () => {
  const s: any = store({ count: 1 });
  const h = history(s);
  s.count = 2;
  h.flush();
  h.undo();
  s.dbl = computed(() => s.count * 2);
  h.flush();
  flush();
  expect(h.canRedo).toBe(true);
  h.redo();
  flush();
  expect(s.count).toBe(2);
  expect("dbl" in s).toBe(true);
  expect(s.dbl).toBe(4);
});

it("redo keeps a method added after undo", () => {
  const s: any = store({ count: 1 });
  const h = history(s);
  s.count = 2;
  h.flush();
  h.undo();
  s.save = () => 1;
  h.flush();
  h.redo();
  flush();
  expect(s.count).toBe(2);
  expect("save" in s).toBe(true);
  expect(s.save()).toBe(1);
});

it("redo keeps a nested computed added after undo", () => {
  const s: any = store({ count: 1, nest: {} });
  const h = history(s);
  s.count = 2;
  h.flush();
  h.undo();
  s.nest.dbl = computed(() => s.count * 2);
  h.flush();
  h.redo();
  flush();
  expect(s.count).toBe(2);
  expect("dbl" in s.nest).toBe(true);
  expect(s.nest.dbl).toBe(4);
});

it("travelTo forward keeps a computed added after travel back", () => {
  const s: any = store({ count: 1 });
  const h = history(s);
  s.count = 2;
  h.flush();
  s.count = 3;
  h.flush();
  h.travelTo(0);
  s.dbl = computed(() => s.count * 2);
  h.flush();
  h.travelTo(2);
  flush();
  expect(s.count).toBe(3);
  expect("dbl" in s).toBe(true);
  expect(s.dbl).toBe(6);
});

it("redo keeps a method named toString added after undo", () => {
  const s: any = store({ count: 1 });
  const h = history(s);
  s.count = 2;
  h.flush();
  h.undo();
  s.toString = () => "kept";
  h.flush();
  h.redo();
  flush();
  expect(s.count).toBe(2);
  expect(s.toString()).toBe("kept");
});

it("travelTo lands exactly before and after deleting a computed", () => {
  const s: any = store({ count: 0 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);
  h.flush();
  s.count = 1;
  h.flush();
  delete s.dbl;
  h.flush();
  s.count = 2;
  h.flush();
  flush();
  expect(h.length).toBe(3);
  h.travelTo(1);
  flush();
  expect(h.currentIndex).toBe(1);
  expect(s.count).toBe(1);
  expect("dbl" in s).toBe(true);
  expect(s.dbl).toBe(2);
  h.travelTo(2);
  flush();
  expect(h.currentIndex).toBe(2);
  expect(s.count).toBe(1);
  expect("dbl" in s).toBe(false);
  expect(s.dbl).toBeUndefined();
  h.travelTo(3);
  flush();
  expect(h.currentIndex).toBe(3);
  expect(s.count).toBe(2);
  expect("dbl" in s).toBe(false);
  h.travelTo(1);
  flush();
  expect(h.currentIndex).toBe(1);
  expect(s.count).toBe(1);
  expect("dbl" in s).toBe(true);
  expect(s.dbl).toBe(2);
});
