import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store } from "../../index";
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
  expect(h.entries.map((e) => e.state.text)).toEqual(["", "ab", "abc"]);
  h.back();
  expect(s.text).toBe("ab");
  vi.advanceTimersByTime(1000);
  expect(h.entries).toHaveLength(3);
});

it("flush() does nothing when no write is waiting", () => {
  const s = store({ n: 0 });
  for (const options of [{}, { throttleMs: 300 }]) {
    const h = history(s, options);
    const before = h.entries.length;
    h.flush();
    h.flush();
    expect(h.entries).toHaveLength(before);
    h.destroy();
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
  expect(h.entries.map((e) => e.state)).toEqual([
    { a: 0, b: 0 },
    { a: 1, b: 0 },
    { a: 3, b: 2 },
  ]);
});
