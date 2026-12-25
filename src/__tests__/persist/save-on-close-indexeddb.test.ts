import { IDBFactory, IDBTransaction } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { store } from "../../index";
import { persist } from "../../persist/indexeddb";

const g = globalThis as any;
const realIndexedDB = g.indexedDB;
beforeEach(() => void (g.indexedDB = new IDBFactory()));
afterEach(() => {
  g.indexedDB = realIndexedDB;
  vi.restoreAllMocks();
});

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
