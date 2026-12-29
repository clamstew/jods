/** Regression: undo then redo across a delete must not bring the key back (#649). */
import { expect, it } from "vitest";
import { computed, store } from "../../index";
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
  expect("dbl" in s).toBe(false);
  expect(s.dbl).toBeUndefined();
  h.undo();
  h.redo();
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
  expect("dbl" in s).toBe(true);
  expect(s.dbl).toBe(2);
  s.count = 3;
  expect(s.dbl).toBe(6);
});

it("undo then redo across deleting a method leaves the key deleted", () => {
  const s: any = store({ n: 0, save: () => 1 });
  const h = history(s);
  s.n = 1;
  h.flush();
  delete s.save;
  h.flush();
  expect("save" in s).toBe(false);
  h.undo();
  expect(typeof s.save).toBe("function");
  h.redo();
  expect("save" in s).toBe(false);
});

it("undo then redo across deleting a non-computed key leaves the key deleted", () => {
  const s: any = store({ extra: 1, n: 0 });
  const h = history(s);
  s.n = 1;
  h.flush();
  delete s.extra;
  h.flush();
  expect("extra" in s).toBe(false);
  h.undo();
  expect(s.extra).toBe(1);
  h.redo();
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
  expect(s.dbl).toBe(2);
  h.travelTo(2);
  expect("dbl" in s).toBe(false);
  expect(s.dbl).toBeUndefined();
});
