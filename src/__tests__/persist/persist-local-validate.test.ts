import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { persist, type LocalPersistOptions } from "../../persist/local";
import { flush } from "../../index";

afterEach(() => localStorage.clear());

const put = (saved: unknown) => localStorage.setItem("k", JSON.stringify(saved));
const stored = (key = "k") => JSON.parse(localStorage.getItem(key)!);
const otherTab = (saved: unknown) => {
  put(saved);
  dispatchEvent(new StorageEvent("storage", { key: "k" }));
};
const open = (state: object, options: LocalPersistOptions) => {
  const s: any = store(state);
  return { s, stop: persist(s, "k", { debounceMs: 0, ...options }) };
};
const hasList = (data: any) => Array.isArray(data.items);

describe("jods/persist/local: validate", () => {
  it.each<[string, (data: any) => any]>([
    ["returns false", hasList],
    ["returns { valid: false }", (data) => ({ valid: hasList(data) })],
    ["returns undefined", (data) => (hasList(data) ? true : undefined)],
    ["throws", (data) => data.items.map(String).length >= 0],
  ])("loads nothing when it %s, and keeps a backup", (_, validate) => {
    const bad = { items: "nap", n: 7 };
    put(bad);
    flush();
    const { s, stop } = open({ items: ["seed"], n: 0 }, { validate });
    expect(s.items).toEqual(["seed"]);
    expect(s.n).toBe(0);
    expect(stored()).toEqual(bad); // nothing is written before a change

    dispatchEvent(new Event("pageshow"));
    flush(); // looks at the storage again
    expect(s.items).toEqual(["seed"]);

    s.n = 1;
    flush();
    expect(s.items).toEqual(["seed"]);
    expect(stored()).toEqual({ items: ["seed"], n: 1 });
    expect(stored("k.backup")).toEqual(bad);
    stop();
    flush();
  });

  it("takes { valid: true } as a yes", () => {
    put({ items: ["nap"] });
    const { s, stop } = open({ items: [] }, { validate: () => ({ valid: true }) });
    expect(s.items).toEqual(["nap"]);
    stop();
  });

  it("loads valid data, and gets it after migrate", () => {
    put({ version: 1, list: ["nap"] });
    const validate = vi.fn(hasList);
    const { s, stop } = open({ items: [] }, {
      version: 2,
      migrate: (old) => ({ version: 2, items: old.list }),
      validate,
    });
    expect(validate.mock.calls[0][0]).toMatchObject({ items: ["nap"] });
    expect(s.items).toEqual(["nap"]);
    expect(localStorage.getItem("k.backup")).toBeNull();
    stop();
  });

  it("is not asked when nothing is stored", () => {
    const validate = vi.fn(() => false);
    const { s, stop } = open({ n: 1 }, { validate });
    expect(validate).not.toHaveBeenCalled();
    expect(s.n).toBe(1);
    stop();
  });

  it("does not take data that is not valid from another tab, and goes on saving", () => {
    put({ items: ["nap"], n: 0 });
    flush();
    const { s, stop } = open({ items: [], n: 0 }, {
      validate: (data) => data.items.map(String).length >= 0,
    });
    otherTab({ items: 5, n: 9 });
    flush();
    expect(s.items).toEqual(["nap"]);
    expect(s.n).toBe(0);

    s.items.push("eat");
    flush();
    expect(stored()).toEqual({ items: ["nap", "eat"], n: 0 });
    expect(stored("k.backup")).toEqual({ items: 5, n: 9 }); // may be a newer version's
    otherTab({ items: ["nap", "eat"], n: 2 });
    flush();
    expect(s.n).toBe(2);
    stop();
    flush();
  });

  it("without validate, everything is loaded: a list can become text on purpose", () => {
    put({ filter: "all", due: "2027-01-01T00:00:00.000Z" });
    const { s, stop } = open({ filter: [], due: new Date(0) }, {});
    expect(s.filter).toBe("all");
    expect(s.due).toBe("2027-01-01T00:00:00.000Z");
    stop();
  });
});

describe("jods/persist/local: saved data that cannot be used, more than once", () => {
  it("keeps the first and the latest backup", () => {
    // Three releases of an app, and none of them takes what the one before has saved
    const first = { items: "nap" };
    put(first);
    flush();
    for (const n of [1, 2, 3]) {
      const { s, stop } = open({ items: [], n: 0 }, { validate: (data) => data.n === n });
      s.n = n;
      flush();
      s.items.push(`work of release ${n}`);
      flush();
      stop();
      flush();
    }
    expect(stored("k.backup")).toEqual(first);
    expect(stored("k.backup2")).toEqual({ items: ["work of release 2"], n: 2 });
    expect(stored()).toEqual({ items: ["work of release 3"], n: 3 });
  });
});

describe("jods/persist/local: a tab with another version", () => {
  const v1 = { version: 1 };
  const v2 = { version: 2, migrate: (old: any) => ({ items: old.items, moved: true }) };

  it("keeps what a newer version saved as a backup, when an old tab saves", () => {
    put({ items: ["nap"], version: 1 });
    flush();
    const old = open({ items: [] }, v1);
    const neu = open({ items: [], moved: false }, v2);
    neu.s.items.push("an hour of work");
    flush();
    const newer = stored();
    expect(newer).toEqual({ items: ["nap", "an hour of work"], moved: true, version: 2 });

    old.s.items.push("click");
    flush();
    expect(stored()).toEqual({ items: ["nap", "click"], version: 1 });
    expect(stored("k.backup")).toEqual(newer);
    neu.stop();
    flush();
    old.stop();
    flush();
  });

  it("makes no backup of what was there at the start, and was read or dropped then", () => {
    put({ items: ["nap"], version: 1 });
    flush();
    const moved = open({ items: [] }, v2);
    dispatchEvent(new Event("pageshow"));
    flush(); // looks at the storage again
    moved.s.items.push("eat");
    flush();
    expect(stored().items).toEqual(["nap", "eat"]);
    expect(localStorage.getItem("k.backup")).toBeNull();
    moved.stop();
    flush();

    const fresh = open({ items: [] }, { version: 3 });
    dispatchEvent(new Event("pageshow"));
    flush();
    fresh.s.items.push("run");
    flush();
    expect(stored()).toEqual({ items: ["run"], version: 3 });
    expect(localStorage.getItem("k.backup")).toBeNull();
    fresh.stop();
    flush();
  });
});
