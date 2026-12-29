import { IDBFactory, IDBObjectStore, IDBTransaction } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { persist } from "../../persist/indexeddb";

const g = globalThis as any;
const realIndexedDB = g.indexedDB;
beforeEach(() => void (g.indexedDB = new IDBFactory()));
afterEach(() => {
  g.indexedDB = realIndexedDB;
  sessionStorage.clear();
  vi.restoreAllMocks();
});

const spillKey = (key: string, dbName = "jods", storeName = "persist") =>
  dbName + "\n" + storeName + "\n" + key;

it("commits a waiting write before the page is gone", async () => {
  const s = store({ text: "" });
  const stop = await persist(s, "k", { debounceMs: 5000 });
  s.text = "last";
  flush();
  const commit = vi.spyOn(IDBTransaction.prototype as any, "commit");
  window.dispatchEvent(new Event("pagehide"));
  flush();
  // No later: nothing async runs on a page that is closing
  expect(commit).toHaveBeenCalledTimes(1);

  await new Promise((r) => setTimeout(r, 20));
  const next = store({ text: "" });
  await persist(next, "k");
  expect(next.text).toBe("last");

  // Nothing waits, and nothing is left behind after stop()
  window.dispatchEvent(new Event("pagehide"));
  flush();
  s.text = "after";
  flush();
  stop();
  flush();
  await new Promise((r) => setTimeout(r, 20));
  const calls = commit.mock.calls.length;
  window.dispatchEvent(new Event("pagehide"));
  flush();
  expect(commit).toHaveBeenCalledTimes(calls);
});

it("commits a waiting write when the page is hidden", async () => {
  const s = store({ text: "" });
  await persist(s, "k", { debounceMs: 5000 });
  s.text = "last";
  flush();
  const commit = vi.spyOn(IDBTransaction.prototype as any, "commit");
  vi.spyOn(Document.prototype, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  flush();
  expect(commit).toHaveBeenCalledTimes(1);
});

it("recovers a pagehide write after IndexedDB abort (#536)", async () => {
  const first = store({ pending: "init" });
  const stop = await persist(first, "k", { debounceMs: 5000 });
  first.pending = "P1-unsaved";
  flush();

  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: any[]) {
    const req = put.apply(this, args as any);
    queueMicrotask(() => {
      try {
        this.transaction.abort();
        flush();
      } catch {
        /* already finished */
      }
    });
    flush();
    return req;
  } as any;
  flush();

  window.dispatchEvent(new Event("pagehide"));
  flush();
  expect(sessionStorage.getItem(spillKey("k"))).toContain("P1-unsaved");
  IDBObjectStore.prototype.put = put;
  flush();
  stop();
  flush();
  await new Promise((r) => setTimeout(r, 20));

  const next = store({ pending: "init" });
  await persist(next, "k");
  expect(next.pending).toBe("P1-unsaved");
  await new Promise((r) => setTimeout(r, 20));
  expect(sessionStorage.getItem(spillKey("k"))).toBeNull();
});

describe("a spill that stays, because the page was gone before it could remove it (#544)", () => {
  const wait = () => new Promise((r) => setTimeout(r, 30));
  const tab = async (write?: (s: any) => void) => {
    const s: any = store({ dark: false, b: "" });
    const stop = await persist(s, "k", { debounceMs: 5 });
    write?.(s);
    await wait();
    stop();
    await wait();
    return { ...s };
  };
  // Leaves with a change that is not saved. arrives: IndexedDB still finishes the write
  const leave = async (arrives: boolean) => {
    const s: any = store({ dark: false, b: "" });
    const stop = await persist(s, "k", { debounceMs: 5000 });
    s.dark = true;
    const commit = vi.spyOn(IDBTransaction.prototype as any, "commit");
    if (!arrives) commit.mockImplementation(function (this: any) { this.abort(); });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    window.dispatchEvent(new Event("pagehide"));
    const spill = sessionStorage.getItem(spillKey("k"))!;
    await wait();
    commit.mockRestore();
    error.mockRestore();
    stop();
    await wait();
    sessionStorage.setItem(spillKey("k"), spill);
  };

  it.each([true, false])("counts when nobody saved since, write arrived: %s", async (arrives) => {
    await tab((s) => (s.b = "first"));
    await leave(arrives);
    expect(await tab()).toEqual({ dark: true, b: "first" });
    expect(sessionStorage.getItem(spillKey("k"))).toBeNull();
    expect(await tab()).toEqual({ dark: true, b: "first" });
  });

  it("counts also when nothing was ever saved", async () => {
    await leave(false);
    expect(await tab()).toEqual({ dark: true, b: "" });
    expect(await tab()).toEqual({ dark: true, b: "" });
  });

  it("keeps its number away from stores with other names", async () => {
    const other: any = store({ n: 0 });
    const stop = await persist(other, "k.id", { debounceMs: 0 });
    other.n = 7;
    await wait();
    stop();
    await tab((s) => (s.b = "first"));
    const again: any = store({ n: 0 });
    (await persist(again, "k.id"))();
    flush();
    expect(again.n).toBe(7);
  });

  it.each<[string, (s: any) => void, any]>([
    ["something new", (s) => (s.b = "tab 2"), { b: "tab 2" }],
    ["the values from before", (s) => (s.dark = false), { dark: false }],
  ])("does not undo what another tab saved later: %s", async (_, write, expected) => {
    await tab((s) => (s.b = "first"));
    await leave(true);
    const spill = sessionStorage.getItem(spillKey("k"))!;
    sessionStorage.clear(); // the other tab has its own
    await tab(write);
    sessionStorage.setItem(spillKey("k"), spill);
    expect(await tab()).toMatchObject(expected);
    expect(await tab()).toMatchObject(expected);
  });
});

it("does not spill over data that could not be loaded, so it still gets its backup (#544)", async () => {
  const s: any = store({ list: ["important"] });
  (await persist(s, "k", { version: 1, debounceMs: 0 }))();
  flush();
  const first = await persist(s, "k", { version: 1, debounceMs: 0 });
  s.list.push("more");
  flush();
  first();
  flush();
  await new Promise((r) => setTimeout(r, 20));
  const migrate = () => {
    throw new Error("cannot read it");
  };
  const next: any = store({ list: [] });
  const stop = await persist(next, "k", { version: 2, debounceMs: 5000, migrate, onError() {} });
  next.list.push("new");
  flush();
  window.dispatchEvent(new Event("pagehide"));
  flush();
  expect(sessionStorage.getItem(spillKey("k"))).toBeNull();
  stop();
  flush();
  await new Promise((r) => setTimeout(r, 20));
  const old: any = store({ list: [] });
  await persist(old, "k.backup", { version: 1 });
  expect(old.list).toEqual(["important", "more"]);
});

it("scopes the spill key by dbName, storeName, and key", async () => {
  const a = store({ n: 1 });
  const b = store({ n: 2 });
  await persist(a, "a", { dbName: "db-a", storeName: "one", debounceMs: 5000 });
  await persist(b, "b", { dbName: "db-b", storeName: "two", debounceMs: 5000 });
  a.n = 11;
  flush();
  b.n = 22;
  flush();
  window.dispatchEvent(new Event("pagehide"));
  flush();
  expect(sessionStorage.getItem(spillKey("a", "db-a", "one"))).toContain("11");
  expect(sessionStorage.getItem(spillKey("b", "db-b", "two"))).toContain("22");
  expect(sessionStorage.getItem(spillKey("a", "db-b", "two"))).toBeNull();
});

it("clears the spill after a normal IndexedDB save", async () => {
  const s = store({ n: 0 });
  const stop = await persist(s, "k", { debounceMs: 0 });
  s.n = 1;
  await new Promise((r) => setTimeout(r, 20));
  expect(sessionStorage.getItem(spillKey("k"))).toBeNull();
  stop();
});

it("still saves when sessionStorage throws", async () => {
  const s = store({ n: 0 });
  const stop = await persist(s, "k", { debounceMs: 5000 });
  s.n = 4;
  flush();
  const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  window.dispatchEvent(new Event("pagehide"));
  flush();
  setItem.mockRestore();
  flush();
  await new Promise((r) => setTimeout(r, 20));
  const next = store({ n: 0 });
  await persist(next, "k");
  expect(next.n).toBe(4);
  stop();
  flush();
});

it("does not spill when sessionStorage is missing", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("blocked");
    },
  });
  const s = store({ n: 0 });
  const stop = await persist(s, "k", { debounceMs: 0 });
  s.n = 3;
  await new Promise((r) => setTimeout(r, 20));
  stop();
  if (descriptor) Object.defineProperty(globalThis, "sessionStorage", descriptor);
  const again = store({ n: 0 });
  await persist(again, "k");
  expect(again.n).toBe(3);
});
