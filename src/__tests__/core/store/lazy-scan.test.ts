import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { store, onUpdate, flush } from "../../../index";
import { debug } from "../../../utils/debug";

describe("lazy initial scan correctness", () => {
  let warnSpy: any;

  beforeEach(() => {
    debug.configure({ enabled: true, categories: ["store"] });
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it("copies a frozen nested object before the first write", () => {
    const frozen = Object.freeze({ nested: Object.freeze({ count: 1 }) });
    const s = store({ box: frozen as { nested: { count: number } } });

    // First interaction is writing into the frozen nested object
    s.box.nested.count = 2;
    expect(s.box.nested.count).toBe(2);
    // Original frozen input remains unchanged and frozen
    expect(frozen.nested.count).toBe(1);
    expect(Object.isFrozen(frozen)).toBe(true);
    expect(Object.isFrozen(frozen.nested)).toBe(true);
  });

  it("links a nested store before first notify even when outer is never read", () => {
    const inner = store({ count: 1 });
    const outer = store({ inner });
    let hits = 0;

    // Subscribe to outer without reading outer.inner first
    const off = onUpdate(outer, () => {
      hits++;
    });
    expect(hits).toBe(1);

    // Mutate inner directly; outer's subscriber must be notified
    inner.count = 2;
    flush();
    expect(hits).toBe(2);
    expect(outer.inner.count).toBe(2);
    off();
  });

  it("links a nested store on first read after inner was already mutated", () => {
    const inner = store({ count: 1 });
    const outer = store({ inner });

    inner.count = 5;
    expect(outer.inner.count).toBe(5);
  });

  it("still emits dev-mode serializability warnings eagerly at store() creation", () => {
    store({ bad: new Map([["a", 1]]) });
    expect(warnSpy).toHaveBeenCalled();
    const msgs = warnSpy.mock.calls.map((c: unknown[]) => String(c[0]));
    expect(msgs.some((m: string) => m.includes("Non-serializable value") && m.includes("bad"))).toBe(true);
  });
});
