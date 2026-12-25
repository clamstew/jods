import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../index";
import { persist } from "../../persist";
import { persist as persistLocal } from "../../persist/local";

const full = new DOMException("The quota has been exceeded.", "QuotaExceededError");
let error: { mock: { calls: unknown[][] } };

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The storage takes nothing until this is called. */
const fill = () => {
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw full;
  });
  return () => spy.mockRestore();
};

const kinds = [
  ["jods/persist/local", (s: any, o: object = {}) => persistLocal(s, "k", o)],
  ["jods/persist", (s: any, o: object = {}) => persist(localStorage, s, { key: "k", ...o })],
] as const;

describe.each(kinds)("%s with a full storage (#441)", (_, start) => {
  it("tells the console once, and saves again when there is room", () => {
    const s = store({ n: 0 });
    const stop = start(s) as () => void;
    const empty = fill();
    for (s.n = 1; s.n < 5; s.n++) vi.advanceTimersByTime(100);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]).toContain(full);

    empty();
    s.n = 9;
    vi.advanceTimersByTime(100);
    expect(JSON.parse(localStorage.getItem("k")!).n).toBe(9);
    stop();
  });

  it("calls onError at each save that fails, and leaves the console alone (#452)", () => {
    const s = store({ n: 0 });
    const onError = vi.fn();
    const stop = start(s, { onError }) as () => void;
    const empty = fill();
    s.n = 1;
    vi.advanceTimersByTime(100);
    s.n = 2;
    vi.advanceTimersByTime(100);
    expect(onError).toHaveBeenCalledTimes(2);
    expect(onError.mock.calls[0][0]).toBe(full);
    expect(error).not.toHaveBeenCalled();

    empty();
    s.n = 3;
    vi.advanceTimersByTime(100);
    expect(onError).toHaveBeenCalledTimes(2);
    stop();
  });

  it("says nothing when all is well", () => {
    const s = store({ n: 0 });
    const stop = start(s) as () => void;
    s.n = 1;
    vi.advanceTimersByTime(100);
    stop();
    expect(error).not.toHaveBeenCalled();
  });
});

describe("jods/persist/local", () => {
  it("says nothing without a storage, as on a server, or with a blocked one", () => {
    const onError = vi.fn();
    vi.spyOn(globalThis, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    const s = store({ n: 0 });
    persistLocal(s, "k");
    persistLocal(s, "k", { onError });
    s.n = 1;
    vi.advanceTimersByTime(100);
    expect(onError).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("tells about a migrate that throws", () => {
    localStorage.setItem("k", '{"n":7,"version":1}');
    const onError = vi.fn();
    const wrong = new Error("wrong");
    const s = store({ n: 0 });
    const migrate = () => {
      throw wrong;
    };
    persistLocal(s, "k", { version: 2, migrate, onError });
    expect(onError).toHaveBeenCalledWith(wrong);
    expect(s.n).toBe(0);
  });
});
