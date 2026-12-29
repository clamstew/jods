import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { persist } from "../../persist";
import { persist as persistLocal } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

const leave = () => window.dispatchEvent(new Event("pagehide"));

it.each([
  ["jods/persist", localStorage, (s: any) => persist(localStorage, s, { key: "k" })],
  ["jods/persist/local", localStorage, (s: any) => persistLocal(s, "k")],
  ["jods/persist/session", sessionStorage, (s: any) => persistSession(s, "k")],
] as const)("%s keeps a write made just before the page closes", (_, storage, start) => {
  const s = store({ text: "" });
  const stop = start(s) as () => void;
  s.text = "last";
  flush();
  expect(storage.getItem("k") ?? "").not.toContain("last");
  leave();
  flush();
  expect(JSON.parse(storage.getItem("k")!).text).toBe("last");

  // Nothing is waiting: another tab's newer value stays
  storage.setItem("k", `{"text":"other tab"}`);
  flush();
  leave();
  flush();
  vi.advanceTimersByTime(1000);
  expect(storage.getItem("k")).toContain("other tab");

  // After stop() the listener is gone
  stop();
  flush();
  s.text = "after";
  flush();
  leave();
  flush();
  expect(storage.getItem("k")).not.toContain("after");
});

// Not jods/persist/local: it listens for other tabs all the time, so it holds the store anyway
it("jods/persist holds the page's listener only while a write waits", () => {
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const calls = (spy: { mock: { calls: any[][] } }) => spy.mock.calls.filter(([type]) => type === "pagehide").length;
  const s = store({ text: "" });
  persist(localStorage, s, { key: "k" }); // never stopped, so a listener would keep the store in memory
  flush();
  expect(calls(add)).toBe(0);
  s.text = "a";
  flush();
  expect(calls(add)).toBe(1);
  const before = calls(remove);
  vi.advanceTimersByTime(100);
  flush();
  expect(calls(remove)).toBe(before + 1);
  vi.restoreAllMocks();
});

it("jods/persist/local adds its listeners once, and stop() removes them, also in onError", () => {
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const kinds = ["pagehide", "pageshow", "storage", "visibilitychange"];
  const pairs = (spy: { mock: { calls: any[][] } }) => spy.mock.calls.filter(([type]) => kinds.includes(type));
  const s = store({ n: 0 });
  const stop = persistLocal(s, "k", { onError: () => stop() });
  for (s.n = 1; s.n < 5; s.n++) vi.advanceTimersByTime(100);
  expect(pairs(add).map(([type]) => type).sort()).toEqual(kinds);
  expect(pairs(remove)).toEqual([]);

  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  s.n = 9;
  flush();
  vi.advanceTimersByTime(100);
  expect(pairs(remove)).toEqual(pairs(add)); // the same functions, so they are really gone
});

it("jods/persist/local saves a write made while it saves", () => {
  const s: any = store({ a: 0 });
  s.meta = { toJSON: () => (s.a < 3 && s.a++, "m") };
  persistLocal(s, "k");
  s.a = 1;
  vi.advanceTimersByTime(1000);
  expect(JSON.parse(localStorage.getItem("k")!).a).toBe(3);
});

it.each([
  ["jods/persist", localStorage, (s: any) => persist(localStorage, s, { key: "k", debounceMs: 2000 })],
  ["jods/persist/local", localStorage, (s: any) => persistLocal(s, "k", { debounceMs: 2000 })],
  ["jods/persist/session", sessionStorage, (s: any) => persistSession(s, "k", { debounceMs: 2000 })],
] as const)("%s saves when the page is hidden: a phone may end it without `pagehide`", (_, storage, start) => {
  const s = store({ text: "" });
  start(s);
  flush();
  s.text = "last";
  flush();
  vi.spyOn(Document.prototype, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  flush();
  expect(JSON.parse(storage.getItem("k")!).text).toBe("last");
});
