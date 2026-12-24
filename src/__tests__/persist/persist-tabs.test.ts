import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, store } from "../../index";
import { persist } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";

// Two stores with one key stand for two tabs. A browser sends "storage" only to
// the other tabs, so each test sends it by hand.
beforeEach(() => void vi.useFakeTimers());
const stops: (() => void)[] = [];
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

const tab = <T extends object>(state: T, options = {}) => {
  const s = store(state) as T;
  stops.push(persist(s, "k", options));
  return s;
};
const wait = () => vi.advanceTimersByTime(150);
const tell = (key: string | null = "k") =>
  window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
const stored = () => JSON.parse(localStorage.getItem("k")!);
const put = (value: unknown) => localStorage.setItem("k", JSON.stringify(value));

describe("jods/persist/local in two tabs", () => {
  it("keeps different keys changed before the event arrives", () => {
    const a = tab({ a: 0, b: 0 });
    const b = tab({ a: 0, b: 0 });
    a.a = 1;
    b.b = 1;
    wait();
    expect(stored()).toEqual({ a: 1, b: 1 });
    tell();
    expect(a).toMatchObject({ a: 1, b: 1 });
    expect(b).toMatchObject({ a: 1, b: 1 });
  });

  it("shows the other tab's list, then adds to it", () => {
    const a = tab({ todos: [] as string[] });
    const b = tab({ todos: [] as string[] });
    a.todos.push("one");
    wait();
    tell();
    b.todos.push("two");
    wait();
    tell();
    expect(stored()).toEqual({ todos: ["one", "two"] });
    expect(a.todos).toEqual(["one", "two"]);
    a.todos.shift();
    wait();
    tell();
    expect(b.todos).toEqual(["two"]);
  });

  it("the last save wins when both changed the same key", () => {
    const a = tab({ todos: [] as string[] });
    const b = tab({ todos: [] as string[] });
    a.todos.push("one");
    b.todos.push("two");
    wait();
    tell();
    expect(stored()).toEqual({ todos: ["two"] });
    expect(a.todos).toEqual(["two"]);
  });

  it("leaves unsaved typing alone", () => {
    const a = tab({ draft: "", theme: "light" });
    const b = tab({ draft: "", theme: "light" });
    a.theme = "dark";
    wait();
    b.draft = "hel";
    tell();
    expect(b).toMatchObject({ draft: "hel", theme: "dark" });
    wait();
    expect(stored()).toEqual({ draft: "hel", theme: "dark" });
  });

  it("removes a key that the other tab deleted, and keeps objects in place", () => {
    put({ a: 1, m: { x: 1, y: 2 }, b: 0 });
    const a: any = tab({});
    const b: any = tab({});
    const m = b.m;
    delete a.a;
    delete a.m.x;
    wait();
    b.b = 1;
    wait();
    expect(stored()).toEqual({ m: { y: 2 }, b: 1 });
    expect("a" in b).toBe(false);
    expect(b.m).toEqual({ y: 2 });
    expect(b.m).toBe(m);
  });

  it("keeps its values when another tab clears storage, and saves them on the next change", () => {
    const a = tab({ a: 0, b: 0 });
    a.a = 1;
    wait();
    localStorage.clear();
    tell(null);
    wait();
    expect(a.a).toBe(1);
    expect(localStorage.getItem("k")).toBeNull();
    a.b = 2;
    wait();
    expect(stored()).toEqual({ a: 1, b: 2 });
  });

  it("leaves cut-off JSON until this tab changes something", () => {
    const a = tab({ a: 0 });
    localStorage.setItem("k", `{"a":`);
    tell();
    wait();
    expect(localStorage.getItem("k")).toBe(`{"a":`);
    a.a = 1;
    wait();
    expect(stored()).toEqual({ a: 1 });
  });

  it("does not take or replace data of another schema version", () => {
    const a = tab({ a: 0 }, { version: 1 });
    put({ a: "new", version: 2 });
    tell();
    wait();
    expect(a.a).toBe(0);
    expect(stored()).toEqual({ a: "new", version: 2 });
  });

  it("shares keys within one schema version", () => {
    const a = tab({ a: 0, b: 0 }, { version: 1 });
    const b = tab({ a: 0, b: 0 }, { version: 1 });
    a.a = 1;
    b.b = 1;
    wait();
    expect(stored()).toEqual({ a: 1, b: 1, version: 1 });
    tell();
    expect(a.b).toBe(1);
    expect(a).not.toHaveProperty("version");
  });

  it.each([{ exclude: ["secret"] }, { include: ["a", "b"] }])(
    "neither saves nor takes a skipped key: %j",
    (options) => {
      const a = tab({ a: 0, b: 0, secret: "mine" }, options);
      put({ a: 1, b: 0, secret: "theirs" });
      tell();
      expect(a).toMatchObject({ a: 1, secret: "mine" });
      a.secret = "changed";
      a.b = 1;
      wait();
      expect(stored()).toEqual({ a: 1, b: 1 });
    }
  );

  it("an event causes no save, also when a subscriber writes", () => {
    let now = 0;
    const make = () => {
      const s = tab({ a: 0, updatedAt: 0 });
      let last = s.a;
      stops.push(
        (s as any).subscribe(() => {
          if (s.a === last) return;
          last = s.a;
          s.updatedAt = ++now;
        })
      );
      return s;
    };
    const a = make();
    const b = make();
    const set = vi.spyOn(Storage.prototype, "setItem");
    a.a = 1;
    wait();
    expect(set).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i++) {
      tell();
      wait();
    }
    expect(b.a).toBe(1);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it("tries again after storage was full", () => {
    const a = tab({ a: 0, b: 0 });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    a.a = 1;
    wait();
    set.mockRestore();
    put({ a: 0, b: 5 });
    tell();
    expect(stored()).toEqual({ a: 1, b: 5 });
    expect(a.b).toBe(5);
  });

  it("recomputes computed() and never saves it", () => {
    const make = () => {
      const s: any = store({
        n: 1,
        twice: computed(() => s.n * 2),
        m: { x: 1, sum: computed(() => s.m.x + s.n) },
      } as any);
      stops.push(persist(s, "k"));
      return s;
    };
    const a = make();
    const b = make();
    a.n = 5;
    a.m.x = 2;
    wait();
    tell();
    expect(stored()).toEqual({ n: 5, m: { x: 2 } });
    expect(b.twice).toBe(10);
    expect(b.m.sum).toBe(7);
    b.n = 6;
    expect(b.twice).toBe(12);
    expect(b.m.sum).toBe(8);
  });

  it("looks again when the page comes back through the Back button", () => {
    const a = tab({ a: 0 });
    put({ a: 1 });
    window.dispatchEvent(new Event("pageshow"));
    expect(a.a).toBe(1);
  });

  it("stop() saves a waiting write and removes the listeners", () => {
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const s = store({ a: 0 });
    const stop = persist(s, "k");
    s.a = 1;
    stop();
    expect(stored()).toEqual({ a: 1 });
    put({ a: 2 });
    tell();
    window.dispatchEvent(new Event("pageshow"));
    expect(s.a).toBe(1);
    const calls = (spy: { mock: { calls: any[][] } }) =>
      new Set(spy.mock.calls.map(([type]) => type));
    expect(calls(add)).toEqual(new Set(["storage", "pageshow", "pagehide"]));
    for (const [type, fn] of add.mock.calls) expect(remove).toHaveBeenCalledWith(type, fn);
  });

  it("jods/persist/session does not listen: its storage belongs to one tab", () => {
    const add = vi.spyOn(window, "addEventListener");
    stops.push(persistSession(store({ a: 0 }), "k"));
    expect(add).not.toHaveBeenCalled();
  });
});
