import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { persist } from "../../persist";
import { persist as persistLocal } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";

const full = new DOMException("The quota has been exceeded.", "QuotaExceededError");
let error: { mock: { calls: unknown[][] } };

beforeEach(() => {
  localStorage.clear();
  flush();
  sessionStorage.clear();
  flush();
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
  ["jods/persist/session", (s: any, o: object = {}) => persistSession(s, "k", o)],
  ["jods/persist", (s: any, o: object = {}) => persist(localStorage, s, { key: "k", ...o })],
] as const;

describe.each(kinds)("%s with a full storage (#441, #497)", (name, start) => {
  const storage = name === "jods/persist/session" ? sessionStorage : localStorage;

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
    expect(JSON.parse(storage.getItem("k")!).n).toBe(9);
    stop();
  });

  it("calls onError at each save that fails, and leaves the console alone (#452)", () => {
    const s = store({ n: 0 });
    const onError = vi.fn();
    const stop = start(s, { onError }) as () => void;
    const empty = fill();
    s.n = 1;
    flush();
    vi.advanceTimersByTime(100);
    s.n = 2;
    flush();
    vi.advanceTimersByTime(100);
    expect(onError).toHaveBeenCalledTimes(2);
    expect(onError.mock.calls[0][0]).toBe(full);
    expect(error).not.toHaveBeenCalled();

    empty();
    flush();
    s.n = 3;
    flush();
    vi.advanceTimersByTime(100);
    expect(onError).toHaveBeenCalledTimes(2);
    stop();
    flush();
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

describe.each([
  ["jods/persist/local", "localStorage", kinds[0][1]],
  ["jods/persist/session", "sessionStorage", kinds[1][1]],
] as const)("%s", (_, kind, start) => {
  it("says nothing without a storage, as on a server, or with a blocked one", () => {
    const onError = vi.fn();
    vi.spyOn(globalThis, kind, "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    const s = store({ n: 0 });
    start(s);
    start(s, { onError });
    s.n = 1;
    vi.advanceTimersByTime(100);
    expect(onError).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("tells about a migrate that throws", () => {
    globalThis[kind].setItem("k", '{"n":7,"version":1}');
    const onError = vi.fn();
    const wrong = new Error("wrong");
    const s = store({ n: 0 });
    const migrate = () => {
      throw wrong;
    };
    start(s, { version: 2, migrate, onError });
    expect(onError.mock.calls).toEqual([[wrong]]);
    expect(s.n).toBe(0);
  });
});

it("jods/persist/session tells about data that is cut off, and still about the save after it (#497)", () => {
  sessionStorage.setItem("k", '{"n":7');
  flush();
  const s = store({ n: 0 });
  const stop = persistSession(s, "k");
  expect(error.mock.calls).toEqual([[expect.any(SyntaxError)]]);
  fill();
  flush();
  s.n = 1;
  flush();
  vi.advanceTimersByTime(100);
  expect(error).toHaveBeenCalledTimes(2);
  stop();
  flush();
});
