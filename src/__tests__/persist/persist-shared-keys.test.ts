import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// persist(storage, [a, b]) when two stores share a top-level key (#317)
let published: typeof import("../../persist");
let main: typeof import("../../index");

const store = (state: object): any => main.store(state);
const computed = (run: () => any): any => main.computed(run);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  main = await import("../../index");
  published = await import("../../persist");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const shared = /stores share "n"/;

describe("two stores with the same key in one persist()", () => {
  it("throws instead of saving one value for both stores", () => {
    const storage = memory();
    const a = store({ n: 1, x: 1 });
    const b = store({ n: 2, y: 1 });
    expect(() => published.persist(storage, [a, b], { key: "k" })).toThrow(shared);
    a.n = 10;
    b.n = 20;
    expect(storage.data.size).toBe(0);
    expect(a.n).toBe(10);
    expect(b.n).toBe(20);
  });

  it("throws when a shared key is added later, and does not save the clash", () => {
    const storage = memory();
    const a = store({ x: 1 });
    const b = store({ y: 1 });
    published.persist(storage, [a, b], { key: "k", debounceMs: 0 });
    a.late = 1;
    expect(() => {
      b.late = 2;
    }).toThrow(/stores share "late"/);
    vi.advanceTimersByTime(200);
    expect(storage.data.get("k") ?? "").not.toContain('"late":2');
  });

  it("throws for a computed key that shares a name with another store", () => {
    const a = store({ n: 1 });
    const b: any = store({ y: 1, n: computed(() => 5) });
    expect(() => published.persist(memory(), [a, b], { key: "k" })).toThrow(shared);
  });

  it("does not throw when the stores have no key in common", () => {
    const storage = memory();
    const a = store({ a: 1 });
    const b = store({ b: 1 });
    published.persist(storage, [a, b], { key: "k", debounceMs: 0 });
    a.a = 2;
    vi.advanceTimersByTime(200);
    expect(JSON.parse(storage.data.get("k")!)).toEqual({ a: 2, b: 1 });
  });

  it("does not throw for one store in a list, or the same store twice", () => {
    const s = store({ n: 1 });
    expect(() => published.persist(memory(), [s], { key: "k" })).not.toThrow();
    expect(() => published.persist(memory(), [s, s], { key: "k" })).not.toThrow();
  });

  it("does not throw for methods with the same name", () => {
    const a = store({
      x: 1,
      reset() {
        return 1;
      },
    });
    const b = store({
      y: 1,
      reset() {
        return 2;
      },
    });
    expect(() => published.persist(memory(), [a, b], { key: "k" })).not.toThrow();
  });

  it("still loads saved data when each store has its own persist() and key", () => {
    const storage = memory();
    const start = () => {
      const a = store({ n: 1 });
      const b = store({ n: 2 });
      published.persist(storage, a, { key: "a" });
      published.persist(storage, b, { key: "b" });
      return [a, b];
    };
    const [a, b] = start();
    a.n = 10;
    b.n = 20;
    vi.advanceTimersByTime(200);
    expect(start().map((s: any) => s.n)).toEqual([10, 20]);
  });
});
