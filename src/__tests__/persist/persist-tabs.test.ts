import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, store } from "../../index";
import { batch, beginBatch, commitBatch } from "../../batch";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { json } from "../../json";
import { persist } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";
import { acts, alive, chosen, plain } from "../helpers/chosen";
import { follow } from "../helpers/follow";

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
    expect(localStorage.getItem("k.backup")).toBe(`{"a":`);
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
      follow(b, (now: any) => calls.push("arg " + JSON.stringify(now.l)), {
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

  it("a frozen list in the store does not stop later changes", () => {
    put({ tags: ["c"], n: 0 });
    const s: any = tab({ tags: Object.freeze(["a", "b"]), n: 0 });
    const seen: number[] = [];
    stops.push(s.subscribe(() => void seen.push(s.n), { skipInitialCall: true }));
    s.n = 5;
    expect(seen).toEqual([5]);
    wait();
    expect(stored().n).toBe(5);
  });

  it("two persist() calls on one store do not stop later changes", () => {
    const set = (key: string, value: unknown) =>
      localStorage.setItem(key, JSON.stringify(value));
    const get = (key: string) => JSON.parse(localStorage.getItem(key)!);
    set("ka", { a: [1] });
    set("kb", { b: [1] });
    const s: any = store({});
    stops.push(
      persist(s, { key: "ka", include: ["a"], debounceMs: 0 }),
      persist(s, { key: "kb", include: ["b"], debounceMs: 0 })
    );
    const seen: unknown[] = [];
    stops.push(s.subscribe(() => void seen.push([...s.a, ...s.b])));
    // Both keys change before the first event, so the second persist() takes its
    // value while the first one still puts values into the store.
    set("ka", { a: [2] });
    set("kb", { b: [3] });
    tell("ka");
    tell("kb");
    expect(s).toMatchObject({ a: [2], b: [3] });
    seen.length = 0;
    s.a.push(4);
    s.b.push(5);
    expect(seen).toEqual([
      [2, 4, 3],
      [2, 4, 3, 5],
    ]);
    wait();
    expect([get("ka"), get("kb")]).toEqual([{ a: [2, 4] }, { b: [3, 5] }]);
  });

  describe("readers that are not subscribers of this store", () => {
    const items = (...n: number[]) => n.map((id) => ({ id, price: id }));
    const open = () => {
      put({ items: items(1, 2, 3, 4) });
      return tab({}) as any;
    };
    const take = (value: unknown) => {
      put(value);
      tell();
    };
    const settled = (b: any, ...n: number[]) => {
      expect(b.items).toEqual(items(...n));
      b.other = 1;
      wait();
      expect(stored()).toEqual({ items: items(...n), other: 1 });
    };

    it.each<[string, (l: any[]) => unknown, unknown]>([
      ["for-of", (l) => { let t = 0; for (const i of l) t += i.price; return t; }, 7],
      ["find", (l) => l.find((i) => i.id === 4)?.price, 4],
      ["map", (l) => l.map((i) => i.price).join(), "3,4"],
    ])("another store's subscriber reads the list with %s", (_, read, result) => {
      const b = open();
      const cart = store({ value: null as unknown });
      let runs = 0;
      stops.push(
        cart.subscribe(() => {
          runs++;
          cart.value = read(b.items);
        })
      );
      runs = 0;
      take({ items: items(3, 4) });
      expect(cart.value).toBe(result);
      expect(runs).toBe(1);
      settled(b, 3, 4);
      b.items.push({ id: 5, price: 5 });
      expect(runs).toBe(2);
    });

    it("runs once when several keys change, and sees all of them", () => {
      put({ items: items(1, 2), other: { x: 1 }, n: 1 });
      const b: any = tab({});
      const view = store({ n: 0 });
      const seen: string[] = [];
      stops.push(
        view.subscribe(() => {
          void view.n;
          seen.push(b.items.length + ":" + b.other.x + ":" + b.n);
        })
      );
      take({ items: items(2), other: { x: 2 }, n: 2 });
      expect(seen).toEqual(["2:1:1", "1:2:2"]);
    });

    it.each([
      ["uses batch()", false],
      ["leaves a beginBatch() open", true],
    ])("a subscriber that %s between two keys does no harm", (_, left) => {
      put({ n: 1, items: items(1, 2, 3, 4), z: 1 });
      const b: any = tab({});
      const cart = store({ sum: 0 });
      let runs = 0;
      let open1 = left;
      stops.push(
        b.subscribe(
          () => {
            if (open1) beginBatch(b);
            else if (!left) batch(b, () => void (b.count = b.n));
            open1 = false;
          },
          { skipInitialCall: true }
        ),
        cart.subscribe(() => {
          let sum = 0;
          for (const i of b.items) sum += i.price;
          cart.sum = sum;
          runs++;
        })
      );
      runs = 0;
      take({ n: 2, items: items(3, 4), z: 2 });
      if (left) commitBatch();
      expect(cart.sum).toBe(7);
      expect(runs).toBe(1);
      expect(b).toMatchObject({ n: 2, z: 2 });
      b.items.pop();
      expect(cart.sum).toBe(3);
      wait();
      expect(stored()).toMatchObject({ n: 2, items: items(3), z: 2 });
    });

    it("a reader that throws harms neither the list nor the other readers", () => {
      const b = open();
      const [one, two] = [store({ n: 0 }), store({ n: 0 })];
      let fail = false;
      stops.push(
        one.subscribe(() => {
          let sum = 0;
          for (const i of b.items) sum += i.price;
          one.n = sum;
          if (fail) throw new Error("reader");
        }),
        two.subscribe(() => void (two.n = b.items.length))
      );
      fail = true;
      take({ items: items(3, 4) });
      expect([one.n, two.n]).toEqual([7, 2]);
      fail = false;
      settled(b, 3, 4);
      take({ items: items(4), other: 1 });
      expect([one.n, two.n]).toEqual([4, 1]);
    });

    it("an event during an open beginBatch() waits for commitBatch()", () => {
      const b = open();
      const cart = store({ n: 0 });
      let own = 0;
      let other = 0;
      stops.push(
        b.subscribe(() => void (b.items.length, own++)),
        cart.subscribe(() => {
          other++;
          cart.n = b.items.length;
        })
      );
      own = other = 0;
      beginBatch(b);
      try {
        b.mine = 1;
        take({ items: items(3, 4) });
        b.mine = 2;
        // Nested writes wait too, and json() must not answer from its cache
        for (const price of [9, 3]) {
          b.items[0].price = price;
          expect(json(b).items[0].price).toBe(price);
        }
        expect([own, other]).toEqual([0, 0]);
      } finally {
        commitBatch();
      }
      expect([own, other, cart.n]).toEqual([1, 1, 2]);
      expect(b).toMatchObject({ items: items(3, 4), mine: 2 });
      // The store notifies as usual afterwards, and batch() still works
      b.items.pop();
      expect([own, other, cart.n]).toEqual([2, 2, 1]);
      batch(b, () => {
        b.items.push({ id: 5, price: 5 });
        b.items.push({ id: 6, price: 6 });
      });
      expect([own, other, cart.n]).toEqual([3, 3, 3]);
      wait();
      expect(stored()).toEqual({ items: items(3, 5, 6), mine: 2 });
    });

    it("a reader that stopped, or an element that left, before its turn does not run", () => {
      const b = open();
      const other = store({ n: 0 });
      let runs = 0, ready = false;
      // It reads the same and came first. One that reads nothing runs after all who read a key.
      stops.push(
        b.subscribe(() => {
          void b.items.length;
          if (!ready) return;
          stop();
          el.remove();
        })
      );
      const stop = other.subscribe(() => {
        runs++;
        void b.items.length;
      });
      let renders = 0;
      class TabsReader extends JodsElement {
        render() {
          renders++;
          return html`${b.items.length}`;
        }
      }
      TabsReader.define("tabs-reader");
      const el = document.body.appendChild(document.createElement("tabs-reader"));
      runs = renders = 0;
      ready = true;
      take({ items: items(3, 4) });
      wait();
      expect([runs, renders]).toEqual([0, 0]);
      settled(b, 3, 4);
    });

    it("a reader that writes to this store causes no save, and its value is kept", () => {
      const b = open();
      const other = store({ n: 0 });
      stops.push(
        other.subscribe(() => {
          void other.n;
          b.total = b.items.reduce((sum: number, i: any) => sum + i.price, 0);
          if (b.items.length > 1) b.items = b.items.slice(-1);
        })
      );
      wait();
      const set = vi.spyOn(Storage.prototype, "setItem");
      put({ items: items(3, 4), total: 0 });
      set.mockClear();
      tell();
      wait();
      expect(set).not.toHaveBeenCalled();
      expect(b.items).toEqual(items(4));
      expect(b.total).toBe(4);
      b.n = 1;
      wait();
      expect(stored()).toEqual({ items: items(4), total: 4, n: 1 });
    });

    it("computed() outside the store, and what depends on it, follow", () => {
      const b = open();
      const sum = computed(() => b.items.reduce((t: number, i: any) => t + i.price, 0));
      const other = store({ n: 0 });
      const own: number[] = [];
      let runs = 0;
      stops.push(
        b.subscribe(() => void own.push(sum())),
        other.subscribe(() => {
          runs++;
          other.n = sum();
        })
      );
      own.length = runs = 0;
      take({ items: items(3, 4) });
      expect(own).toEqual([7]);
      expect([other.n, runs]).toEqual([7, 1]);
    });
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
    expect(calls(add)).toEqual(new Set(["storage", "pageshow", "pagehide", "visibilitychange"]));
    for (const [type, fn] of add.mock.calls) expect(remove).toHaveBeenCalledWith(type, fn);
  });

  // `a.current = a.tasks[0]` puts one object at two places. What the other tab chose was written into
  // it, so the first task became a second "two", and the next save lost it for all tabs
  const board = (one: any = 1, two: any = 2) => ({
    tasks: [{ id: one, text: "one", tags: ["x"] }, { id: two, text: "two", tags: ["x"] }],
    current: null as any,
  });

  it.each([[1, 2], [0, 1], [1, 0], ["", "b"], [1, undefined]])("the other tab chooses another item: the list keeps its items (ids %j, %j)", (...ids) => {
    const a = tab(board(...ids));
    const b = tab(board(...ids));
    a.current = a.tasks[0];
    wait();
    tell();
    b.current = b.tasks[1];
    wait();
    tell();
    expect(JSON.stringify(a)).toBe(JSON.stringify({ ...board(...ids), current: board(...ids).tasks[1] }));
    expect(a.current).toBe(a.tasks[1]); // as in the other tab: the chosen one is the one in the list
    a.current.tags.push("y"); // and nothing inside is shared with the first task
    a.tasks.push({ id: 3, text: "three", tags: [] });
    wait();
    tell();
    expect(stored().tasks.map((task: any) => [task.text, task.tags.length])).toEqual([["one", 1], ["two", 2], ["three", 0]]);
    expect(b.tasks.map((task) => task.text)).toEqual(["one", "two", "three"]);
  });

  it.each(acts)("the other tab %s: each task keeps its method, getter and computed value", (_, act, ids, id) => {
    const a = chosen();
    const b = chosen();
    stops.push(persist(a, "k"), persist(b, "k"));
    act(b);
    wait();
    tell();
    expect(plain(a)).toEqual([...ids, id].map((id) => [id, 0]));
    expect(a.tasks.indexOf(a.current)).toBe(ids.indexOf(id)); // the chosen one is the one in the list
    expect(alive(a)).not.toContain(false);
    wait();
    tell();
    expect(plain(b)).toEqual(plain(a));
    b.tasks[0].n = 5; // and what the other tab changes after that is the same in both
    wait();
    tell();
    expect(plain(a)).toEqual(plain(b));
  });

  it("the other tab deletes the chosen item: the list keeps the next one", () => {
    const a = tab(board());
    const b = tab(board());
    a.current = a.tasks[0];
    wait();
    tell();
    b.tasks.shift();
    wait();
    tell();
    expect([a.tasks.map((task) => task.text), a.current.text]).toEqual([["two"], "one"]);
  });

  it("a store that begins with a chosen item: after a reload the list has all items", () => {
    const start = () => {
      const { tasks } = board();
      return { tasks, current: tasks[0] };
    };
    const a = tab(start());
    a.current = a.tasks[1];
    wait();
    const b = tab(start());
    expect([b.tasks.map((task) => task.text), b.current.text]).toEqual([["one", "two"], "two"]);
  });

  // The last save wins for `current`, as always. What counts here is the list
  it("one tab chooses another item, the other one changes the item from before: the list has both", () => {
    const a = tab(board());
    const b = tab(board());
    a.current = a.tasks[0];
    wait();
    tell();
    b.current = b.tasks[1];
    a.current.text = "ONE";
    wait();
    tell();
    expect([a, b, stored()].map((s) => s.tasks.map((task: any) => task.text))).toEqual(Array(3).fill(["ONE", "two"]));
  });

  it.each([
    ["in a list", (s: any) => (s.picked = [...s.picked, s.tasks[0]]), (s: any) => (s.picked = [s.tasks[1]]), (s: any) => s.picked[0]],
    ["in an object", (s: any) => (s.ui = { open: true, task: s.tasks[0] }), (s: any) => (s.ui.task = s.tasks[1]), (s: any) => s.ui.task],
  ])("the second place is %s", (_, choose, change, at) => {
    const start = () => ({ ...board(), picked: [] as any[], ui: { open: false, task: null as any } });
    const a = tab(start());
    const b = tab(start());
    choose(a);
    wait();
    tell();
    change(b);
    wait();
    tell();
    expect([a.tasks.map((task) => task.text), at(a).text, at(b).text]).toEqual([["one", "two"], "two", "two"]);
  });

  it("a new one without an id is not linked to something that only looks the same", () => {
    const start = () => ({ ...board(), draft: { text: "" } });
    const a = tab(start());
    const b = tab(start());
    a.current = a.tasks[0];
    wait();
    tell();
    b.current = { text: "" };
    wait();
    tell();
    a.current.text = "typed";
    expect([a.tasks.map((task) => task.text), a.current, a.draft.text]).toEqual([["one", "two"], { text: "typed" }, ""]);
  });

  it("the chosen item gets its real id at both places: it stays one object", () => {
    const a = tab(board("new"));
    const b = tab(board("new"));
    const task = (a.current = a.tasks[0]);
    wait();
    tell();
    b.tasks[0].id = b.current.id = 17;
    wait();
    tell();
    expect([a.current === a.tasks[0], a.current === task]).toEqual([true, true]);
    task.text = "ONE"; // a form that was open already
    wait();
    expect(stored().tasks[0]).toEqual({ id: 17, text: "ONE", tags: ["x"] });
  });

  it("the chosen one keeps its methods after a reload, as the one in the list", () => {
    const task = (id: number, text: string) => ({ id, text, done: false, toggle() { this.done = !this.done; } });
    const start = () => {
      const tasks = [task(1, "one"), task(2, "two")];
      return { tasks, current: tasks[0] };
    };
    const a = tab(start());
    a.current = a.tasks[1];
    wait();
    const b = tab(start());
    b.current.toggle();
    expect(b.tasks.map((item) => [item.text, item.done])).toEqual([["one", false], ["two", true]]);
  });

  it("what is typed while an object gets its first id is not lost", () => {
    const start = () => ({ form: { text: "" } as any });
    const a = tab(start());
    const b = tab(start());
    a.form.text = "Pip";
    b.form.id = 7;
    wait();
    tell();
    expect([a, b, stored()].map((s) => [s.form.id, s.form.text])).toEqual(Array(3).fill([7, "Pip"]));
  });

  it("an object at one place stays that object, with its getters and methods, also with another id", () => {
    const app = () => ({
      user: {
        id: 1,
        name: "Pip",
        get letter() {
          return this.name[0];
        },
        greet() {
          return "Hi " + this.name;
        },
      },
    });
    const a = tab(app());
    const b = tab(app());
    const { user } = a;
    b.user.id = 2;
    b.user.name = "Dewey";
    wait();
    tell();
    expect(a.user).toBe(user);
    expect([user.id, user.name, user.letter, user.greet()]).toEqual([2, "Dewey", "D", "Hi Dewey"]);
    user.name = "Ada";
    wait();
    expect([a.user.letter, stored().user.name]).toEqual(["A", "Ada"]);
  });

  it("jods/persist/session does not listen to other tabs: its storage belongs to one", () => {
    const add = vi.spyOn(window, "addEventListener");
    stops.push(persistSession(store({ a: 0 }), "k"));
    expect(add.mock.calls.map(([type]) => type)).not.toContain("storage");
  });

  // Was 30 s and more: for each of them it went through all of them
  it("a store with 10,000 values of its own loads in no time, also when both tabs changed them", () => {
    const cells = (from: number) => Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => ["c" + i, i + from]));
    const raise = (s: any) => batch(s, () => {
      for (let i = 0; i < 10_000; i++) s["c" + i]++;
    });
    put(cells(1));
    const start = performance.now();
    const a = tab(cells(0));
    const b = tab(cells(0));
    expect([a.c0, a.c9999]).toEqual([1, 10_000]);
    raise(a);
    raise(b);
    wait();
    tell();
    expect([a.c9999, b.c9999, stored().c9999]).toEqual([10_001, 10_001, 10_001]);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
