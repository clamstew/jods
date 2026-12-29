import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { persist } from "../../persist";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

it.each([
  [{ throttleMs: 100 }, 10],
  [{ debounceMs: 100 }, 1],
])("%o during a second of steady writes saves %i times", (options, saves) => {
  const setItem = vi.fn();
  const s = store({ t: 0 });
  persist({ getItem: () => null, setItem }, s, options);
  flush();
  for (let i = 0; i < 20; i++) {
    s.t++;
    flush();
    vi.advanceTimersByTime(50);
  }
  vi.advanceTimersByTime(1000);
  expect(setItem).toHaveBeenCalledTimes(saves);
  expect(JSON.parse(setItem.mock.lastCall![1]).t).toBe(20); // the last write is never dropped
});
