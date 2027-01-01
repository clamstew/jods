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
});
