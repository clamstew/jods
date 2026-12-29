import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { computed, json, store, flush } from "../../index";
import { persist } from "../../persist";
import { persist as persistLocal } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";
import { persist as persistIndexedDB } from "../../persist/indexeddb";

const g = globalThis as any;
const realIndexedDB = g.indexedDB;
beforeEach(() => void (g.indexedDB = new IDBFactory()));
afterEach(() => {
  g.indexedDB = realIndexedDB;
  localStorage.clear();
  sessionStorage.clear();
});

// The user removed the example item the app starts with, and added their own
describe.each([
  ["jods/persist", (s: any) => persist(localStorage, s, { key: "k" })],
  ["jods/persist/local", (s: any) => persistLocal(s, "k")],
  ["jods/persist/session", (s: any) => persistSession(s, "k")],
  ["jods/persist/indexeddb", (s: any) => persistIndexedDB(s, "k")],
] as const)("%s loads a list", (_, start) => {
  const reload = async (make: () => any, change: (s: any) => void) => {
    const first = make();
    const stop: any = await start(first);
    change(first);
    stop();
    await new Promise((r) => setTimeout(r, 20));
    const second = make();
    await start(second);
    return second;
  };

  it("without keys of the default items", async () => {
    const make = () =>
      store({ todos: [{ id: 1, text: "Welcome", pinned: true, by: { name: "us", bot: true } }] as any[] });
    const s = await reload(make, (s) => {
      s.todos = [{ id: 2, text: "Mine", by: { name: "me" } }];
      flush();
    });
    expect(json(s).todos).toEqual([{ id: 2, text: "Mine", by: { name: "me" } }]);
  });

  it("and keeps computed() in the items", async () => {
    const make = () => {
      const s: any = store({
        todos: [{ text: "Welcome", pinned: true, size: computed(() => s.todos[0].text.length) }] as any[],
      });
      return s;
    };
    const s = await reload(make, (s) => {
      s.todos[0].text = "Hi";
      flush();
      delete s.todos[0].pinned;
      flush();
    });
    expect(json(s).todos).toEqual([{ text: "Hi", size: 2 }]);
  });

  it("and keeps methods of the items", async () => {
    const make = () =>
      store({
        // Full persist updates items in place only when they hold a computed()
        todos: [{ id: 1, old: true, two: computed(() => 2), go: () => "went" }] as any[],
      });
    const s = await reload(make, (s) => {
      delete s.todos[0].old;
      flush();
    });
    expect(s.todos[0].go()).toBe("went");
    expect("old" in s.todos[0]).toBe(false);
  });
});

it("jods/persist/local still fills new default keys of an object", () => {
  localStorage.setItem("k", `{"settings":{"theme":"dark"}}`);
  const s = store({ settings: { theme: "light", size: 16 } });
  persistLocal(s, "k");
  expect(json(s).settings).toEqual({ theme: "dark", size: 16 });
});
