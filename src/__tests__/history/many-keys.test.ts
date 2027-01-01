// A store with many keys, for example one for each cell of a sheet. A step is what was written, not all that there is
import { expect, it } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";

it("undo tells only who reads what it changes", () => {
  const s = store<Record<string, number>>({ a: 1, b: 2, c: 3 }), h = history(s), ran = { a: 0, b: 0, keys: 0 };
  onUpdate(s, () => (void s.a, ran.a++));
  onUpdate(s, () => (void s.b, ran.b++));
  onUpdate(s, () => (void Object.keys(s).length, ran.keys++));
  s.b = 20;
  flush();
  const before = { ...ran };
  h.undo();
  expect(json(s)).toEqual({ a: 1, b: 2, c: 3 });
  expect({ a: ran.a - before.a, b: ran.b - before.b, keys: ran.keys - before.keys }).toEqual({ a: 0, b: 1, keys: 0 });
});

it("the keys are in the same order again, whatever came and went", () => {
  const start = () => ({ x: 1, 7: "seven", y: 2, z: 3, 1: "one" }) as Record<string, any>;
  const acts: ((s: any) => void)[] = [
    (s) => delete s.y,
    (s) => (s.n = 4),
    (s) => (delete s.x, (s.x = 5)),
    (s) => (delete s.z, (s.y = 5), (s[3] = "three")),
    (s) => (Object.keys(s).forEach((k) => delete s[k]), (s.only = 1)),
    (s) => ((s.x = -0), delete s[7]),
  ];
  for (const act of acts) {
    const s = store(start()), h = history(s), was = JSON.stringify(s), keys = Object.keys(s);
    act(s);
    flush();
    const now = JSON.stringify(s), then = Object.keys(s);
    for (let i = 0; i < 2; i++) {
      h.undo();
      expect([JSON.stringify(s), Object.keys(s)]).toEqual([was, keys]);
      h.redo();
      expect([JSON.stringify(s), Object.keys(s)]).toEqual([now, then]);
    }
  }
});

it("a getter and a method in it stay what they are", () => {
  const s = store({ n: 1, get double() { return this.n * 2; }, up() { this.n++; } }), h = history(s);
  s.up();
  flush();
  expect(s.double).toBe(4);
  h.undo();
  expect([s.double, typeof s.up]).toEqual([2, "function"]);
  s.up();
  expect(s.double).toBe(4);
});
