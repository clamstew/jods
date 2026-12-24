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
    expect(a).toMatchObject({ a: 1, b: 5 });
    a.b = 6;
    wait();
    expect(stored()).toEqual({ a: 1, b: 6 });
  });

  it("an event takes values, and a waiting change keeps its own timer", () => {
    const a = tab({ a: 0, b: 0, c: 0 });
    const b = tab({ a: 0, b: 0, c: 0 });
    a.a = 1;
    vi.advanceTimersByTime(60);
    b.b = 1;
    const set = vi.spyOn(Storage.prototype, "setItem");
    put({ a: 0, b: 0, c: 1 }); // a third tab
    set.mockClear();
    tell();
    // Saving here would make both tabs save at once, and one change would be lost
    expect(set).not.toHaveBeenCalled();
    expect(a).toMatchObject({ a: 1, b: 0, c: 1 });
    expect(b).toMatchObject({ a: 0, b: 1, c: 1 });
    vi.advanceTimersByTime(45);
    expect(stored()).toEqual({ a: 1, b: 0, c: 1 });
    wait();
    expect(stored()).toEqual({ a: 1, b: 1, c: 1 });
  });

  it("takes the other tab's value when a waiting change is undone", () => {
    const a = tab({ a: 0 });
    a.a = 1;
    put({ a: 5 });
    tell();
    expect(a.a).toBe(1);
    a.a = 0;
    wait();
    expect(a.a).toBe(5);
    expect(stored()).toEqual({ a: 5 });
  });

  it("what a subscriber writes on an event does not put off a waiting save", () => {
    const a = tab({ a: 0, b: 0, at: 0 });
    let last = 0;
    stops.push(
      (a as any).subscribe(() => {
        if (a.b !== last) a.at = last = a.b;
      })
    );
    a.a = 1;
    for (let b = 1; b < 4; b++) {
      vi.advanceTimersByTime(30);
      put({ a: 0, b, at: 0 });
      tell();
    }
    vi.advanceTimersByTime(15);
    expect(stored()).toMatchObject({ a: 1, b: 3 });
  });

  it.each([
    ["another version", `{"token":"x","version":1}`, { version: 2, migrate: (d: any) => d }],
    ["cleared storage", null, {}],
    ["cut-off storage", `{"tok`, {}],
  ])("saves a delete that is the only change: %s", (_, raw, options) => {
    if (_ == "another version") localStorage.setItem("k", raw!);
    const a: any = tab(raw && _ == "another version" ? {} : { token: "x", n: 1 }, options);
    if (_ == "cut-off storage") localStorage.setItem("k", raw!);
    delete a.token;
    wait();
    expect(localStorage.getItem("k")).not.toBeNull();
    expect(stored()).not.toHaveProperty("token");
  });

  it("starts with a value that JSON cannot write, and saves once it can", () => {
    put({ n: 3 });
    const s: any = store({ n: 0, big: 1n } as any);
    stops.push(persist(s, "k"));
    expect(s.n).toBe(3);
    s.big = 0;
    wait();
    expect(stored()).toEqual({ n: 3, big: 0 });
  });

  // Both tabs have a subscriber that rewrites the list. It used to see the other
  // tab's list half merged, and the rest of the merge then left null in it.
  type Rule = (s: any) => void;
  const dedupe: Rule = (s) => {
    const byId = new Map(s.l.map((i: any) => [i.id, i]));
    if (byId.size != s.l.length) s.l = [...byId.values()];
  };
  const shift: Rule = (s) => void (s.l.length > 3 && s.l.shift());
  const slice: Rule = (s) => void (s.l.length > 3 && (s.l = s.l.slice(-3)));
  const sort: Rule = (s) => {
    const sorted = [...s.l].sort((a: any, b: any) => a.id - b.id);
    if (sorted.some((i, n) => i !== s.l[n])) s.l = sorted;
  };
  const ids = (...n: number[]) => n.map((id) => ({ id }));
  it.each<[string, Rule, any[], (l: any[]) => void, any[]]>([
    ["removes duplicate ids", dedupe, ids(1, 2, 3), (l) => l.shift(), ids(2, 3)],
    ["caps with shift()", shift, [1, 2, 3], (l) => l.push(4), [2, 3, 4]],
    ["caps with slice()", slice, [1, 2, 3], (l) => l.push(4), [2, 3, 4]],
    ["keeps it sorted", sort, ids(1, 5), (l) => l.unshift({ id: 0 }), ids(0, 1, 5)],
  ])("a subscriber that rewrites the list: %s", (_, rule, before, act, after) => {
    put({ l: before, deep: { l: before } });
    const [a, b]: any[] = [tab({}), tab({})];
    for (const s of [a, b]) {
      stops.push(s.subscribe(() => rule(s)), s.subscribe(() => rule(s.deep)));
    }
    act(a.l);
    act(a.deep.l);
    wait();
    tell();
    expect(b.l).toEqual(after);
    expect(b.deep.l).toEqual(after);
    b.other = 1;
    wait();
    tell();
    expect(stored()).toEqual({ l: after, deep: { l: after }, other: 1 });
    expect(a.l).toEqual(after);
  });

  it("subscribers run once per key, with the complete value", () => {
    put({ l: ids(1, 2, 3) });
    const b: any = tab({});
    const doubled = computed(() => b.l.length * 2);
    const other = store({ n: 0 });
    const calls: string[] = [];
    stops.push(
      b.subscribe(() => calls.push(JSON.stringify(b.l)), { skipInitialCall: true }),
      b.subscribe((now: any) => calls.push("arg " + JSON.stringify(now.l)), {
        skipInitialCall: true,
      }),
      other.subscribe(() => void (other.n = b.l.length))
    );
    expect(doubled()).toBe(6);
    const item = b.l[0];
    put({ l: ids(2, 3) });
    tell();
    expect(calls).toEqual([`[{"id":2},{"id":3}]`, `arg [{"id":2},{"id":3}]`]);
    expect(b.l[0]).toBe(item);
    expect(doubled()).toBe(4);
    expect(other.n).toBe(2);
    expect(Reflect.ownKeys(b.l)).toEqual(["0", "1", "length"]);
    b.l.push({ id: 4 });
    expect(calls.length).toBe(4);
  });

  it("keeps methods and nested computed() when only the key order differs", () => {
    const b: any = store({ l: [{ id: 1, t: "a", go: () => "went" }], m: { x: 1 } } as any);
    b.m.twice = computed(() => b.m.x * 2);
    stops.push(persist(b, "k"));
    put({ l: [{ t: "b", id: 1 }], m: { y: 1, x: 2 } });
    tell();
    expect(b.l[0].t).toBe("b");
    expect(b.l[0].go()).toBe("went");
    expect(b.m.twice).toBe(4);
  });

  it("a subscriber that throws does not stop later changes", () => {
    const b: any = tab({ l: [1], n: 0 });
    let fail = true;
    const seen: number[] = [];
    stops.push(
      b.subscribe(
        () => {
          if (fail) throw new Error("subscriber");
          seen.push(b.n);
        },
        { skipInitialCall: true }
      )
    );
    put({ l: [1, 2], n: 1 });
    tell();
    expect(b).toMatchObject({ l: [1, 2], n: 1 });
    fail = false;
    b.n = 2;
    expect(seen).toEqual([2]);
    wait();
    expect(stored()).toEqual({ l: [1, 2], n: 2 });
  });

  it("a migrate that throws runs once, and the next change is still saved", () => {
    put({ a: 1, version: 1 });
    const migrate = vi.fn(() => {
      throw new Error("no");
    });
    const a = tab({ a: 0 }, { version: 2, migrate });
    a.a = 5;
    wait();
    expect(migrate).toHaveBeenCalledTimes(1);
    expect(stored()).toEqual({ a: 5, version: 2 });
    expect(localStorage.getItem("k.backup")).toBe(`{"a":1,"version":1}`);
    localStorage.removeItem("k.backup");
  });

  it("keeps a Date that migrate made, and nested defaults", () => {
    put({ at: 9, m: { x: 1 }, version: 1 });
    const a: any = tab({ at: 0, m: { x: 0, y: 2 } } as any, {
      version: 2,
      migrate: (d: any) => ({ ...d, at: new Date(d.at) }),
    });
    expect(a.at.getTime()).toBe(9);
    expect(a.m).toEqual({ x: 1, y: 2 });
  });

  it("does not read storage for an event of another key", () => {
    tab({ a: 0 });
    const get = vi.spyOn(Storage.prototype, "getItem");
    tell("other");
    expect(get).not.toHaveBeenCalled();
    tell();
    expect(get).toHaveBeenCalled();
  });

  it("loads and shares keys named like Object methods", () => {
    put({ toString: 1 });
    const a: any = tab({ toString: 0 } as any);
    expect(a.toString).toBe(1);
  });

  it("works with debounceMs 0", () => {
    const a = tab({ a: 0, b: 0 }, { debounceMs: 0 });
    const b = tab({ a: 0, b: 0 }, { debounceMs: 0 });
    a.a = 1;
    b.b = 1;
    tell();
    expect(stored()).toEqual({ a: 1, b: 1 });
    expect(a.b).toBe(1);
    delete (b as any).a;
    tell();
    expect(a).not.toHaveProperty("a");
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
