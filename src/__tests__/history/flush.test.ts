import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { batch } from "../../batch";
import { history } from "../../history";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("flush() ends the current undo step", () => {
  const s = store({ text: "" });
  const h = history(s, { throttleMs: 300 });
  s.text = "a";
  s.text = "ab";
  h.flush(); // blur
  s.text = "abc";
  h.flush();
  flush();
  expect(h.currentIndex).toBe(2);
  h.undo();
  flush();
  expect(s.text).toBe("ab");
  vi.advanceTimersByTime(1000);
  flush();
  expect(h.currentIndex).toBe(1);
});

it("flush() does nothing when no write is waiting", () => {
  const s = store({ n: 0 });
  for (const options of [{}, { throttleMs: 300 }]) {
    const h = history(s, options);
    const before = h.currentIndex;
    h.flush();
    h.flush();
    flush();
    expect(h.currentIndex).toBe(before);
    h.destroy();
    flush();
    expect(() => h.flush()).not.toThrow();
  }
});

it("flush() inside a batch records what subscribers saw, not a half-finished batch", () => {
  const s = store({ a: 0, b: 0 });
  const h = history(s, { throttleMs: 300 });
  s.a = 1;
  batch(s, () => {
    s.a = 2;
    s.b = 2;
    h.flush();
    s.a = 3;
  });
  vi.advanceTimersByTime(300);
  flush();
  expect(h.currentIndex).toBe(2);
  h.undo();
  flush();
  expect({ a: s.a, b: s.b }).toEqual({ a: 2, b: 2 });
  h.undo();
  flush();
  expect({ a: s.a, b: s.b }).toEqual({ a: 0, b: 0 });
});
