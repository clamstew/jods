// @vitest-environment jsdom
/** What the text of persist() promises: nothing has to be checked or caught. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flush, listOf, store } from "../../index";
import { persist } from "../../live";

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => void vi.restoreAllMocks());
const trip = () => store({ items: listOf({ name: "" }) });

test("damaged data throws nothing, and what comes after it is saved", () => {
  const first = trip();
  persist(first, "trip");
  first.items.push({ name: "Tea" });
  flush();
  const keys = Object.keys(localStorage);
  expect(keys.length).toBeGreaterThan(0);
  for (const bad of ["", "{", "null", "[]", "7", '"x"', '{"ops":1}', '{"ops":[[1,"a",["items"],"x"]],"all":1}', "<html>"]) {
    localStorage.clear();
    for (const key of [...keys, "trip"]) localStorage.setItem(key, bad);
    const t = trip();
    persist(t, "trip");
    expect(Array.isArray(t.items)).toBe(true);
    t.items.push({ name: "new" });
    flush();
    const again = trip();
    persist(again, "trip");
    expect([bad, again.items.at(-1)?.name]).toEqual([bad, "new"]);
  }
});

test("a full storage throws nothing, and open says it", () => {
  const t = trip(), saved = persist(t, "trip");
  expect(saved.open).toBe(true);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
  t.items.push({ name: "Tea" });
  flush();
  expect([t.items.length, saved.open]).toEqual([1, false]);
});

test("a blocked storage throws nothing", () => {
  vi.spyOn(globalThis, "localStorage", "get").mockImplementation(() => { throw new DOMException("blocked", "SecurityError"); });
  const t = trip(), saved = persist(t, "trip");
  t.items.push({ name: "Tea" });
  flush();
  expect([t.items.length, saved.open]).toEqual([1, false]);
});
