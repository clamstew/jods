import { IDBFactory, IDBObjectStore, IDBTransaction } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store } from "../../index";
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
  const commit = vi.spyOn(IDBTransaction.prototype as any, "commit");
  window.dispatchEvent(new Event("pagehide"));
  // No later: nothing async runs on a page that is closing
  expect(commit).toHaveBeenCalledTimes(1);

  await new Promise((r) => setTimeout(r, 20));
  const next = store({ text: "" });
  await persist(next, "k");
  expect(next.text).toBe("last");

  // Nothing waits, and nothing is left behind after stop()
  window.dispatchEvent(new Event("pagehide"));
  s.text = "after";
  stop();
  await new Promise((r) => setTimeout(r, 20));
  const calls = commit.mock.calls.length;
  window.dispatchEvent(new Event("pagehide"));
  expect(commit).toHaveBeenCalledTimes(calls);
});

it("commits a waiting write when the page is hidden", async () => {
  const s = store({ text: "" });
  await persist(s, "k", { debounceMs: 5000 });
  s.text = "last";
  const commit = vi.spyOn(IDBTransaction.prototype as any, "commit");
  vi.spyOn(Document.prototype, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  expect(commit).toHaveBeenCalledTimes(1);
});

it("recovers a pagehide write after IndexedDB abort (#536)", async () => {
  const first = store({ pending: "init" });
  const stop = await persist(first, "k", { debounceMs: 5000 });
  first.pending = "P1-unsaved";

  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: any[]) {
    const req = put.apply(this, args as any);
    queueMicrotask(() => {
      try {
        this.transaction.abort();
      } catch {
        /* already finished */
      }
    });
    return req;
  } as any;

  window.dispatchEvent(new Event("pagehide"));
  expect(sessionStorage.getItem(spillKey("k"))).toContain("P1-unsaved");
  IDBObjectStore.prototype.put = put;
  stop();
  await new Promise((r) => setTimeout(r, 20));

  const next = store({ pending: "init" });
  await persist(next, "k");
  expect(next.pending).toBe("P1-unsaved");
  await new Promise((r) => setTimeout(r, 20));
  expect(sessionStorage.getItem(spillKey("k"))).toBeNull();
});

it("the spill does not undo what another tab saved later", async () => {
  const tab = async (values: any) => {
    const s = store({ a: "", b: "" });
    const stop = await persist(s, "k", { debounceMs: 5 });
    Object.assign(s, values);
    await new Promise((r) => setTimeout(r, 30));
    stop();
    return s;
  };
  await tab({ a: "first" });
  // What a page leaves behind that is gone before it can remove the spill
  const before = '{"a":"first","b":""}';
  const spill = JSON.stringify([before, '{"a":"from tab 1","b":""}']);
  sessionStorage.setItem(spillKey("k"), spill);
  await tab({}); // Nobody saved since: the spill counts
  expect((await tab({})).a).toBe("from tab 1");
  expect(sessionStorage.getItem(spillKey("k"))).toBeNull();

  sessionStorage.setItem(spillKey("k"), spill); // now something else is stored
  await tab({ a: "from tab 2", b: "tab 2" });
  sessionStorage.setItem(spillKey("k"), spill);
  expect({ ...(await tab({})) }).toEqual({ a: "from tab 2", b: "tab 2" });
  expect(sessionStorage.getItem(spillKey("k"))).toBeNull();
});

it("scopes the spill key by dbName, storeName, and key", async () => {
  const a = store({ n: 1 });
  const b = store({ n: 2 });
  await persist(a, "a", { dbName: "db-a", storeName: "one", debounceMs: 5000 });
  await persist(b, "b", { dbName: "db-b", storeName: "two", debounceMs: 5000 });
  a.n = 11;
  b.n = 22;
  window.dispatchEvent(new Event("pagehide"));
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
  const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  window.dispatchEvent(new Event("pagehide"));
  setItem.mockRestore();
  await new Promise((r) => setTimeout(r, 20));
  const next = store({ n: 0 });
  await persist(next, "k");
  expect(next.n).toBe(4);
  stop();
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
