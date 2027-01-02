// onSave runs after a save that worked, so an app can take away a warning from onError.
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../index";
import { persist } from "../../persist";
import { persist as persistIndexedDB } from "../../persist/indexeddb";
import { persist as persistLocal } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";

const g = globalThis as any;
const realIndexedDB = g.indexedDB;
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  g.indexedDB = new IDBFactory();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  g.indexedDB = realIndexedDB;
  vi.restoreAllMocks();
});

const kinds = [
  ["jods/persist/local", (s: any, o: object) => persistLocal(s, "k", o), "web"],
  ["jods/persist/session", (s: any, o: object) => persistSession(s, "k", o), "web"],
  ["jods/persist/indexeddb", (s: any, o: object) => persistIndexedDB(s, "k", o), "idb"],
  ["jods/persist", (s: any, o: object) => persist(localStorage, s, { key: "k", ...o }), "web"],
] as const;

describe.each(kinds)("%s onSave (#511)", (name, start, box) => {
  it("runs after each save that worked, and not after a load", async () => {
    const onSave = vi.fn();
    const s: any = store({ n: 0 });
    const stop = await start(s, { debounceMs: 0, onSave });
    expect(onSave).not.toHaveBeenCalled();
    s.n = 1;
    await wait();
    expect(onSave).toHaveBeenCalledTimes(1);
    s.n = 2;
    await wait();
    expect(onSave).toHaveBeenCalledTimes(2);
    stop();
  });

  it("does not run when the save failed, and runs when a later save works", async () => {
    const onSave = vi.fn();
    const onError = vi.fn();
    const s: any = store({ n: 0 });
    const stop = await start(s, { debounceMs: 0, onSave, onError });
    const put =
      box === "idb"
        ? vi.spyOn(IDBObjectStore.prototype as any, "put")
        : vi.spyOn(Storage.prototype, "setItem");
    put.mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    s.n = 1;
    await wait();
    expect(onError).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    put.mockRestore();
    s.n = 2;
    await wait();
    expect(onSave).toHaveBeenCalledTimes(1);
    stop();
  });

  it("a throw from onSave is not a failed save", async () => {
    const onSave = vi.fn(() => {
      throw new Error("onSave");
    });
    const onError = vi.fn();
    const told = vi.spyOn(console, "error").mockImplementation(() => {});
    const s: any = store({ n: 0 });
    const stop = await start(s, { debounceMs: 0, onSave, onError });
    const put =
      box === "idb"
        ? vi.spyOn(IDBObjectStore.prototype as any, "put")
        : vi.spyOn(Storage.prototype, "setItem");
    s.n = 1;
    await wait();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    expect(told).toHaveBeenCalled();
    const writes = put.mock.calls.length;
    stop();
    await wait();
    expect(onError).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(put.mock.calls.length).toBe(writes);
    if (box !== "idb")
      expect(
        JSON.parse((name.includes("session") ? sessionStorage : localStorage).getItem("k")!).n
      ).toBe(1);
  });
});

it("jods/persist/session with debounceMs 0 calls onSave once after the second look", async () => {
  const onSave = vi.fn();
  const s: any = store({ name: "", address: "" });
  const stop = persistSession(s, "k", { debounceMs: 0, onSave });
  s.name = "Ann";
  await wait();
  expect(onSave).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event("pagehide"));
  Object.defineProperty(document, "hidden", { value: true, configurable: true });
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  await wait();
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
  window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  sessionStorage.setItem("k", '{"name":"Ann","address":"Main Street 1"}');
  s.name = "Anna";
  await wait(250);
  expect(s).toMatchObject({ name: "Anna", address: "Main Street 1" });
  expect(onSave).toHaveBeenCalledTimes(2);
  stop();
  delete (document as any).hidden;
});

it("jods/persist with async storage: a throw from onSave is not a failed save", async () => {
  const onSave = vi.fn(() => {
    throw new Error("onSave");
  });
  const onError = vi.fn();
  const told = vi.spyOn(console, "error").mockImplementation(() => {});
  const late = {
    getItem: async (k: string) => localStorage.getItem(k),
    setItem: async (k: string, v: string) => localStorage.setItem(k, v),
  };
  const s: any = store({ n: 0 });
  const stop = await persist(late, s, { key: "k", debounceMs: 0, onSave, onError });
  s.n = 1;
  await wait();
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onError).not.toHaveBeenCalled();
  expect(told).toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem("k")!).n).toBe(1);
  stop();
});
