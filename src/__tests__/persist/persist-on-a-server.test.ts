// @vitest-environment node
// New versions of Node have a localStorage and a sessionStorage. On a server that is one storage for all visitors
import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { persist as persistLocal } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";

const entries: Array<
  ["localStorage" | "sessionStorage", string, typeof persistLocal]
> = [
  ["localStorage", "jods/persist/local", persistLocal],
  ["sessionStorage", "jods/persist/session", persistSession],
];

describe.each(entries)("%s: %s on a server", (kind, _, persist) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, kind);
  const give = (value: unknown) =>
    Object.defineProperty(globalThis, kind, { configurable: true, value });
  const storage = (data: Map<string, string>) => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(globalThis, kind);
    if (before) Object.defineProperty(globalThis, kind, before);
  });

  it("does nothing, also when Node has a storage", () => {
    const data = new Map<string, string>([["cart", '{"items":["a pen"]}']]);
    give(storage(data));
    const cart = store({ items: [] as string[] });
    const stop = persist(cart, "cart", { debounceMs: 0 });
    expect(cart.items).toEqual([]);
    cart.items.push("a book");
    stop();
    expect([...data]).toEqual([["cart", '{"items":["a pen"]}']]);
  });

  it("says nothing when that storage has no methods, as localStorage in Node 25", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const onError = vi.fn();
    give({});
    const cart = store({ items: [] as string[] });
    persist(cart, "cart")();
    persist(cart, "cart", { onError })();
    expect(error).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("stops without an error when the browser of a test is gone already", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const data = new Map<string, string>();
    give(storage(data));
    vi.stubGlobal("window", globalThis);
    const cart = store({ items: [] as string[] });
    const stop = persist(cart, "cart", { debounceMs: 0 });
    cart.items.push("a book");
    expect(data.get("cart")).toBe('{"items":["a book"]}');
    vi.unstubAllGlobals();
    expect(stop).not.toThrow();
  });
});
