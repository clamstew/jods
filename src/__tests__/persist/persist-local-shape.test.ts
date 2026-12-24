import { afterEach, describe, expect, it } from "vitest";
import { store } from "../../core/store";
import { persist } from "../../persist/local";

afterEach(() => localStorage.clear());

const load = (saved: unknown, state: object, options = {}) => {
  localStorage.setItem("k", JSON.stringify(saved));
  const s: any = store(state);
  return { s, stop: persist(s, "k", { debounceMs: 0, ...options }) };
};
const stored = (key = "k") => JSON.parse(localStorage.getItem(key)!);

describe("jods/persist/local: a saved value of another shape than the store's", () => {
  it.each([
    ["text for a list", "nap", ["seed"]],
    ["an object for a list", { 0: "nap" }, ["seed"]],
    ["a number for an object", 3, { a: 1 }],
    ["a list for an object", [1], { a: 1 }],
    ["false for a list", false, ["seed"]],
  ])("keeps the store's value: %s", (_, saved, own) => {
    const { s, stop } = load({ x: saved, name: "Ada" }, { x: own, name: "" });
    expect(s.x).toEqual(own);
    expect(s.name).toBe("Ada"); // the rest is loaded
    expect(stored().x).toEqual(saved); // nothing is written before a change
    expect(localStorage.getItem("k.backup")).toBeNull();

    s.name = "Bob";
    expect(stored()).toEqual({ x: own, name: "Bob" });
    expect(stored("k.backup")).toEqual({ x: saved, name: "Ada" });
    stop();
  });

  it("loads null, and any value where the store has no list or object", () => {
    const { s, stop } = load(
      { user: null, size: "auto", open: { id: 1 }, extra: [1] },
      { user: { name: "Ada" }, size: 3, open: null }
    );
    expect(s.user).toBeNull();
    expect(s.size).toBe("auto");
    expect(s.open).toEqual({ id: 1 });
    expect(s.extra).toEqual([1]);
    stop();
  });

  it("checks what migrate returns, and backs up the original", () => {
    const { s, stop } = load({ version: 1, items: "a" }, { items: ["seed"], n: 0 }, {
      version: 2,
      migrate: (old: any) => ({ ...old, n: 5 }),
    });
    expect(s.items).toEqual(["seed"]);
    expect(s.n).toBe(5);
    s.n = 6;
    expect(stored("k.backup")).toEqual({ version: 1, items: "a" });
    stop();
  });

  it("takes another shape from an open tab: that is a real change", () => {
    const { s, stop } = load({ filter: ["a"] }, { filter: [] });
    localStorage.setItem("k", JSON.stringify({ filter: "all" }));
    dispatchEvent(new StorageEvent("storage", { key: "k" }));
    expect(s.filter).toBe("all");
    stop();
  });

  it("another tab's save after a skipped value does not bring it back", () => {
    const { s, stop } = load({ items: "nap", n: 0 }, { items: ["seed"], n: 0 });
    localStorage.setItem("k", JSON.stringify({ items: "nap", n: 1 }));
    dispatchEvent(new StorageEvent("storage", { key: "k" }));
    expect(s.items).toEqual(["seed"]);
    expect(s.n).toBe(1);
    stop();
  });
});
