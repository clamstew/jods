import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beginBatch, commitBatch } from "../../batch";
import { store, flush } from "../../index";
import { history } from "../../history";
import { persist } from "../../persist/local";
import { storeOf, subscribe } from "../../core/store/engine";

// A person types in one tab, and another tab changes the same list before the
// letters are saved. As in persist-tabs.test.ts, two stores stand for two tabs.
beforeEach(() => void vi.useFakeTimers());
const stops: (() => void)[] = [];
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});

const copy = (value: any) => JSON.parse(JSON.stringify(value));
const tab = (state: any, options = {}): any => {
  const s = store(copy(state));
  stops.push(persist(s, "k", options));
  return s;
};
const tell = () =>
  window.dispatchEvent(new StorageEvent("storage", { key: "k" }));
const stored = () => JSON.parse(localStorage.getItem("k")!);
const wait = (ms = 150) => vi.advanceTimersByTime(ms);
const names = (s: any) => s.list.map((item: any) => item?.name);
const three = { list: [{ name: "a" }, { name: "b" }, { name: "c" }] };

type Change = (list: any[]) => unknown;
const typed: Change = (list) => (list[0].name = "XY");
const typedLast: Change = (list) => (list[2].name = "XY");

describe("jods/persist/local: one tab types while another changes the same list", () => {
  const cases: [string, Change, Change, string[]][] = [
    [
      "adds an item",
      typed,
      (l) => l.push({ name: "d" }),
      ["XY", "b", "c", "d"],
    ],
    [
      "adds two items",
      typed,
      (l) => l.push({ name: "d" }, { name: "e" }),
      ["XY", "b", "c", "d", "e"],
    ],
    [
      "changes another item",
      typedLast,
      (l) => (l[0].name = "A"),
      ["A", "b", "XY"],
    ],
    ["removes the last item", typed, (l) => l.pop(), ["XY", "b"]],
    ["removes an item after it", typed, (l) => l.splice(1, 1), ["XY", "c"]],
    [
      "swaps two other items",
      typed,
      (l) => l.push(l.splice(1, 1)[0]),
      ["XY", "c", "b"],
    ],
  ];
  for (const [what, mine, theirs, want] of cases) {
    for (const start of ["saved before", "nothing saved yet"]) {
      for (const first of ["typing", "the other change"]) {
        it(`the other tab ${what}; first ${first}; ${start}`, () => {
          if (start === "saved before")
            localStorage.setItem("k", JSON.stringify(three));
          const a = tab(three);
          const b = tab(three);
          const [one, two] =
            first === "typing" ? [mine, theirs] : [theirs, mine];
          one(a.list);
          flush();
          wait(60);
          flush();
          two(b.list);
          flush();
          wait(60);
          flush(); // a saves
          tell();
          flush(); // b takes it, and keeps what waits
          expect(names(b)).toEqual(want);
          wait(60);
          flush(); // b saves
          tell();
          flush();
          expect([names(a), names(b), names(stored())]).toEqual([
            want,
            want,
            want,
          ]);
        });
      }
    }
  }

  it("also when the event comes only after both have saved", () => {
    const a = tab(three);
    const b = tab(three);
    typed(a.list);
    flush();
    b.list.push({ name: "d" });
    flush();
    wait();
    flush();
    expect(names(stored())).toEqual(["XY", "b", "c", "d"]);
    tell();
    flush();
    expect(names(a)).toEqual(["XY", "b", "c", "d"]);
  });

  it("keeps the letters when this tab removed an item before it, and the other one added one", () => {
    const a = tab(three);
    const b = tab(three);
    b.list.shift();
    flush();
    b.list[0].name = "XY";
    flush();
    a.list.push({ name: "d" });
    flush();
    wait();
    flush();
    tell();
    flush();
    expect(names(stored())).toEqual(["XY", "c", "d"]);
    expect(names(a)).toEqual(["XY", "c", "d"]);
  });

  it("goes on typing through several changes of the other tab", () => {
    const a = tab(three);
    const b = tab(three);
    let text = "";
    for (let i = 0; i < 20; i++) {
      a.list[0].name = text += i % 10; // never a pause of 100 ms, so nothing is saved
      wait(50);
      if (i % 5 === 2) {
        b.list.push({ name: `new ${i}` });
        wait(20);
      }
      tell();
      expect(a.list[0].name).toBe(text);
    }
    wait();
    tell();
    const want = [text, "b", "c", "new 2", "new 7", "new 12", "new 17"];
    expect([names(a), names(b), names(stored())]).toEqual([want, want, want]);
  });

  it("the last save wins when both changed one place: no item is mixed or doubled", () => {
    const both: [string, Change, Change][] = [
      ["the same text", typed, (l) => (l[0].name = "A")],
      ["different keys of one item", typed, (l) => (l[0].done = true)],
      ["the last item, which the other tab removed", typedLast, (l) => l.pop()],
      [
        "a new last item each",
        (l) => l.push({ name: "d" }),
        (l) => l.push({ name: "e", done: true }),
      ],
      ["an item, and the order", typed, (l) => l.reverse()],
    ];
    for (const [what, mine, theirs] of both) {
      localStorage.clear();
      flush();
      const a = tab(three);
      const b = tab(three);
      theirs(a.list);
      flush();
      wait(50);
      flush();
      mine(b.list);
      flush();
      const want = copy(b.list);
      wait();
      flush();
      tell();
      flush();
      expect(stored().list, what).toEqual(want);
      expect(copy(a.list), what).toEqual(want);
      expect(copy(b.list), what).toEqual(want);
    }
  });

  it("nested objects: each place comes from the tab that changed it", () => {
    const start = {
      trip: {
        name: "A",
        from: { day: 1, city: "X" },
        old: 1,
        tags: ["a", "b"],
      },
    };
    const a = tab(start);
    const b = tab(start);
    a.trip.from.day = 2;
    flush();
    delete a.trip.old;
    flush();
    a.trip.tags.push("c");
    flush();
    b.trip.name = "B";
    flush();
    b.trip.from.city = "Y";
    flush();
    b.trip.tags[0] = "A";
    flush();
    b.trip.more = null;
    flush();
    wait();
    flush();
    tell();
    flush();
    const want = {
      name: "B",
      from: { day: 2, city: "Y" },
      tags: ["A", "b", "c"],
      more: null,
    };
    for (const s of [stored(), a, b]) expect(s.trip).toEqual(want);
    expect("old" in b.trip).toBe(false);
  });

  it("an object may have a key that is named like a method of lists", () => {
    const start = { view: { filter: "all", sort: "name", page: 1 } };
    const a = tab(start);
    const b = tab(start);
    a.view.sort = "date";
    flush();
    b.view.page = 2;
    flush();
    wait();
    flush();
    tell();
    flush();
    const want = { filter: "all", sort: "date", page: 2 };
    for (const s of [stored(), a, b]) expect(s.view).toEqual(want);
  });

  it("the item in which someone types stays the same object, and readers run once", () => {
    const a = tab(three);
    const b = tab(three);
    const item = b.list[0];
    item.name = "XY";
    flush();
    const seen: string[][] = [];
    stops.push(
      subscribe(storeOf(b), () => seen.push(names(b)), true),
    );
    flush();
    a.list.push({ name: "d" });
    flush();
    b.list[0].name = "XYZ";
    flush();
    seen.length = 0;
    flush();
    wait(99);
    flush();
    localStorage.setItem(
      "k",
      JSON.stringify({ list: [...three.list, { name: "d" }] }),
    );
    flush();
    tell();
    flush();
    expect(b.list[0]).toBe(item);
    expect(seen).toEqual([["XYZ", "b", "c", "d"]]);
  });

  it("what another tab adds while someone types is one undo step", () => {
    const a = tab(three);
    const b = tab(three);
    const steps = history(b);
    stops.push(() => steps.destroy?.());
    b.list[0].name = "XY";
    steps.flush();
    a.list.push({ name: "d" });
    const before = steps.currentIndex;
    wait(99);
    localStorage.setItem(
      "k",
      JSON.stringify({ list: [...three.list, { name: "d" }] }),
    );
    tell();
    flush();
    expect(names(b)).toEqual(["XY", "b", "c", "d"]);
    expect(steps.currentIndex - before).toBe(1);
  });

  it("a cleared storage does not double or drop anything", () => {
    const a = tab(three);
    const b = tab(three);
    typed(a.list);
    flush();
    wait();
    flush();
    tell();
    flush();
    localStorage.clear();
    flush();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    flush();
    typedLast(b.list);
    flush();
    a.list.push({ name: "d" });
    flush();
    wait();
    flush();
    tell();
    flush();
    const want = ["XY", "b", "XY", "d"];
    expect([names(a), names(b), names(stored())]).toEqual([want, want, want]);
  });

  for (const debounceMs of [100, 0]) {
    it(`keeps what is written in an open batch, debounceMs ${debounceMs}`, () => {
      const a = tab(three, { debounceMs });
      const b = tab(three, { debounceMs });
      beginBatch(a);
      flush();
      a.list[0].name = "XY";
      flush(); // the batch is open, so no subscriber knows
      b.list.push({ name: "d" });
      flush();
      wait();
      flush();
      tell();
      flush();
      expect(a.list[0].name).toBe("XY");
      a.list[0].name = "XYZ";
      flush();
      commitBatch();
      flush();
      wait();
      flush();
      tell();
      flush();
      const want = ["XYZ", "b", "c", "d"];
      expect([names(a), names(b), names(stored())]).toEqual([want, want, want]);
    });
  }

  it("letters that could not be saved stay unsaved, and are not replaced", () => {
    const onError = vi.fn();
    const a = tab(three, { onError });
    a.list[1].name = "B";
    flush();
    wait();
    flush();
    const full = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("full");
      });
    typed(a.list);
    flush();
    wait();
    flush();
    full.mockRestore();
    flush();
    expect(onError).toHaveBeenCalledTimes(1);
    localStorage.setItem(
      "k",
      JSON.stringify({
        list: [{ name: "a" }, { name: "B" }, { name: "c" }, { name: "d" }],
      }),
    );
    flush();
    tell();
    flush();
    expect(names(a)).toEqual(["XY", "B", "c", "d"]);
    a.more = 1;
    flush();
    wait();
    flush();
    expect(names(stored())).toEqual(["XY", "B", "c", "d"]);
  });

  it("a failed save is tried again when the page is hidden", () => {
    const a = tab(three, { onError: () => {} });
    const full = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("full");
      });
    typed(a.list);
    flush();
    wait();
    flush();
    full.mockRestore();
    flush();
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    flush();
    expect(names(stored())).toEqual(["XY", "b", "c"]);
  });

  it("onError may call stop(), also when the storage is gone", () => {
    const s: any = store({ a: 0 });
    let calls = 0;
    const stop = persist(s, "k", { onError: () => (calls++, stop()) });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("gone");
    });
    s.a = 1;
    flush();
    wait();
    flush();
    expect(calls).toBe(1);
  });

  // Tab A types in its item without a pause. Tab B adds, changes and removes others.
  it("loses no letter and no item with random timings", () => {
    let seed = 1;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      localStorage.clear();
      flush();
      if (random(2)) localStorage.setItem("k", JSON.stringify(three));
      const debounceMs = [100, 100, 30, 0][random(4)];
      const a = tab(three, { debounceMs });
      const b = tab(three, { debounceMs });
      const want = copy(three.list);
      let nextA = 0;
      let nextB = random(200);
      for (let now = 0; now < 1500; now++) {
        if (now === nextA) {
          want[0].name += String.fromCharCode(97 + random(26));
          flush();
          a.list[0].name = want[0].name;
          flush();
          nextA += 50 + random(150);
          flush(); // 5 to 20 letters a second
        }
        if (now === nextB) {
          const how = random(3);
          if (how === 0 || want.length < 3)
            for (const list of [want, b.list]) list.push({ name: `n${now}` });
          else if (how === 1)
            for (const list of [want, b.list])
              list[list.length - 1].name = `e${now}`;
          else for (const list of [want, b.list]) list.pop();
          nextB += 20 + random(400);
          flush();
        }
        const before = localStorage.getItem("k");
        wait(1);
        flush();
        if (localStorage.getItem("k") !== before) tell();
      }
      wait();
      flush();
      tell();
      flush();
      wait();
      flush();
      const all = want.map((item: any) => item.name);
      expect([names(a), names(b), names(stored())], `round ${round}`).toEqual([
        all,
        all,
        all,
      ]);
      stops.splice(0).forEach((stop) => stop());
      flush();
    }
  });
});

it("jods/persist/local keeps start values that were not saved yet", () => {
  localStorage.setItem("k", '{"a":1,"b":{"x":1}}');
  const s = tab({ a: 0, b: { x: 0, y: 2 }, c: 3, d: [4] });
  expect(copy(s)).toEqual({ a: 1, b: { x: 1, y: 2 }, c: 3, d: [4] });
});

for (const before of ['{"a":1}', "", "not JSON"])
  it(`jods/persist/local keeps a new key when a tab with an older app saves without it; stored before: ${before || "nothing"}`, () => {
    if (before) localStorage.setItem("k", before);
    const s = tab({ a: 0, font: { size: 3 } });
    localStorage.setItem("k", '{"a":2}');
    tell();
    expect(copy(s)).toEqual({ a: 2, font: { size: 3 } });
  });

for (const start of ["stored before", "nothing stored yet"])
  it(`jods/persist/local: a start value that the other tab deletes is gone here too; ${start}`, () => {
    const state = { note: "", token: "x" };
    if (start === "stored before") localStorage.setItem("k", JSON.stringify(state));
    const a = tab(state);
    const b = tab(state);
    a.note = "1";
    flush();
    wait();
    flush();
    tell();
    flush();
    delete a.token;
    flush();
    wait();
    flush();
    tell();
    flush();
    expect(copy(b)).toEqual({ note: "1" });
    b.note = "2";
    flush();
    wait();
    flush();
    expect(stored()).toEqual({ note: "2" });
  });

describe("jods/persist/local: the keys of an item are in another order in the other tab", () => {
  const first = { id: 1, due: 5, name: "a" };
  const second = { id: 2, name: "b", due: 6 };

  it("typing in another key does not undo the other tab's change", () => {
    const a = tab({ list: [first, second], note: "" });
    const b = tab({ list: [first, second], note: "" });
    b.list.shift();
    flush(); // a now has the values of `second` in the order of `first`
    wait();
    flush();
    tell();
    flush();
    b.list[0].name = "B";
    flush();
    wait(50);
    flush();
    a.note = "typed";
    flush();
    wait(60);
    flush();
    tell();
    flush();
    a.note = "typed on";
    flush();
    wait();
    flush();
    tell();
    flush();
    const want = { list: [{ id: 2, name: "B", due: 6 }], note: "typed on" };
    for (const s of [stored(), a, b]) expect(copy(s)).toEqual(want);
  });

  it("both tabs may change different items", () => {
    localStorage.setItem("k", '{"list":[{"name":"a","id":1},{"name":"b","id":2}]}');
    flush();
    const state = { list: [{ id: 1, name: "a" }, { id: 2, name: "b" }] };
    const a = tab(state);
    const b = tab(state);
    a.list[0].name = "A";
    flush();
    wait(50);
    flush();
    b.list[1].name = "B";
    flush();
    wait();
    flush();
    tell();
    flush();
    expect([names(a), names(b)]).toEqual([
      ["A", "B"],
      ["A", "B"],
    ]);
  });
});

it("jods/persist/local: a key deleted in the other tab stays deleted when the storage is cleared", () => {
  const start = { note: "", token: "secret" };
  const a = tab(start);
  const b = tab(start);
  a.note = "1";
  flush();
  wait();
  flush();
  tell();
  flush();
  delete b.token;
  flush(); // someone signs out there
  wait();
  flush();
  tell();
  flush();
  expect("token" in a).toBe(false);
  for (const raw of ["{cut off", null]) {
    if (raw) localStorage.setItem("k", raw);
    else localStorage.clear();
    tell();
    flush();
    expect("token" in a).toBe(false);
  }
  a.note = "2";
  flush();
  wait();
  flush();
  expect(stored()).toEqual({ note: "2" });
});

it("jods/persist/local: a key deleted in the other tab stays deleted when letters are taken back", () => {
  const a = tab({ list: [{ name: "a" }], note: "" });
  const b = tab({ list: [{ name: "a" }], note: "" });
  a.note = "1";
  flush();
  wait();
  flush();
  tell();
  flush();
  delete a.list;
  flush();
  wait(50);
  flush();
  b.list[0].name = "ab";
  flush();
  wait(60);
  flush();
  tell();
  flush(); // a has saved without `list`, but b has changed it
  b.list[0].name = "a";
  flush();
  wait();
  flush();
  tell();
  flush();
  expect([copy(a), copy(b)]).toEqual([{ note: "1" }, { note: "1" }]);
});

it("jods/persist/local: letters that were taken back do not replace the other tab's change", () => {
  const a = tab(three);
  const b = tab(three);
  a.list[0].name = "A";
  wait(50);
  b.list[0].name = "ab";
  wait(60);
  tell(); // both changed this item, so b keeps its letters
  b.list[0].name = "a";
  wait();
  tell();
  expect([names(a), names(b)]).toEqual([
    ["A", "b", "c"],
    ["A", "b", "c"],
  ]);
});

it("jods/persist/local leaves the storage alone when JSON cannot write the store", () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  localStorage.setItem("k", '{"version":1,"a":1}');
  flush();
  const onError = vi.fn();
  const s = tab({ a: 0 }, { version: 1, onError });
  s.big = BigInt(10);
  flush();
  wait();
  flush();
  expect(onError).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem("k")).toBe('{"version":1,"a":1}');
});

describe("jods/persist/local: both tabs make an item with the same new id", () => {
  // Apps that count (`id: nextId++`), or a server that sends an item to both tabs
  const two = {
    list: [
      { id: 1, name: "a" },
      { id: 2, name: "b" },
    ],
  };
  const ids = (list: any[]) => list.map((item) => item.id);

  for (const first of ["A", "B"]) {
    it(`one tab also removed an item: no list gets two items with one id; ${first} saves first`, () => {
      const a = tab(two);
      const b = tab(two);
      const removeAndAdd = () => {
        a.list.pop();
        flush();
        a.list.push({ id: 3, name: "from A" });
        flush();
      };
      const add = () => b.list.push({ id: 3, name: "from B" });
      const [one, other] =
        first == "A" ? [removeAndAdd, add] : [add, removeAndAdd];
      one();
      flush();
      wait(50);
      flush();
      other();
      flush();
      wait(60);
      flush();
      tell();
      flush();
      wait(60);
      flush();
      tell();
      flush();
      // As before jods merged lists: the last save wins
      const want = first == "A" ? [1, 2, 3] : [1, 3];
      expect([ids(a.list), ids(b.list), ids(stored().list)]).toEqual([
        want,
        want,
        want,
      ]);
      expect(a.list.at(-1).name).toBe(first == "A" ? "from B" : "from A");
    });
  }

  it("the two items are in two lists of one top-level key", () => {
    const start = { board: { todo: two.list, done: [] } };
    const a = tab(start);
    const b = tab(start);
    a.board.todo.push({ id: 3, name: "from A" });
    flush();
    b.board.done.push({ id: 3, name: "from B" });
    flush();
    wait();
    flush();
    tell();
    flush();
    expect(ids(a.board.todo)).toEqual([1, 2]);
    expect(copy(a.board.done)).toEqual([{ id: 3, name: "from B" }]);
    expect(copy(b)).toEqual(copy(a));
  });

  it("with different new ids both changes stay", () => {
    const a = tab(two);
    const b = tab(two);
    a.list.pop();
    flush();
    a.list.push({ id: "x", name: "from A" });
    flush();
    b.list.push({ id: "y", name: "from B" });
    flush();
    wait();
    flush();
    tell();
    flush();
    expect([ids(a.list), ids(b.list)]).toEqual([
      [1, "x", "y"],
      [1, "x", "y"],
    ]);
  });

  it("typing stays, also when the new item has an `id` inside that is not new", () => {
    const by = { id: 7 };
    const start = {
      list: [
        { id: 1, name: "a", by },
        { id: 2, name: "b", by },
      ],
    };
    const a = tab(start);
    const b = tab(start);
    a.list[0].name = 'says "id":3';
    flush();
    b.list.push({ id: 3, name: "c", by });
    flush();
    wait();
    flush();
    tell();
    flush();
    expect(names(a)).toEqual(['says "id":3', "b", "c"]);
    expect(names(b)).toEqual(names(a));
  });

  it("a list in which both changed one item does not hold back the next list", () => {
    const start = {
      first: [
        { id: 1, name: "a" },
        { id: 2, name: "b" },
      ],
      ...two,
    };
    const a = tab(start);
    const b = tab(start);
    a.first[0] = { id: 8, name: "from A" };
    flush();
    a.first[1].name = "from A";
    flush();
    b.first[1].name = "from B";
    flush();
    a.list[0].name = "A";
    flush();
    b.list.push({ id: 3, name: "c" });
    flush();
    wait();
    flush();
    tell();
    flush();
    expect(copy(a.first)).toEqual([
      { id: 1, name: "a" },
      { id: 2, name: "from B" },
    ]);
    expect(names(a)).toEqual(["A", "b", "c"]);
    expect(names(b)).toEqual(names(a));
  });
});
