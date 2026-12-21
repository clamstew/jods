import { describe, it, expect } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { batch } from "../../../batch/index";
import { STORE_CTX } from "../../../core/store/store-meta";

function signalsOf(s: object) {
  return (s as any)[STORE_CTX].signals as Map<string, [{ __del?: number }, unknown]>;
}

describe("deleted-key __del tombstone pruning", () => {
  it("does not accumulate tombstones for dynamic keys with no computed dependents", () => {
    const s = store<Record<string, number>>({});
    const signals = signalsOf(s);

    for (let i = 0; i < 50; i++) {
      const key = "k" + i;
      s[key] = i;
      delete s[key];
      expect(signals.has(key)).toBe(false);
    }

    expect(signals.size).toBe(0);
    expect(Object.keys(s)).toEqual([]);
  });

  it("keeps a tombstone while a computed depends on the deleted key", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => ("a" in s ? s.a : -1));
    expect(c()).toBe(1);

    delete s.a;
    const signals = signalsOf(s);
    expect(signals.has("a")).toBe(true);
    expect((signals.get("a")![0] as any).__del).toBe(1);
    expect(c()).toBe(-1);

    s.a = 4;
    expect(c()).toBe(4);
    expect("a" in s).toBe(true);
  });

  it("recomputes a value-reading computed after delete and re-add", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => (s.a == null ? 0 : s.a * 2));
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(c() as number);
    });
    seen.length = 0;

    delete s.a;
    expect(c()).toBe(0);
    expect(seen).toEqual([0]);

    s.a = 5;
    expect(c()).toBe(10);
    expect(seen).toEqual([0, 10]);
  });

  it("prunes an unrelated deleted key even when another computed is live", () => {
    const s = store({ keep: 1, drop: 2 } as { keep: number; drop?: number });
    const c = computed(() => s.keep);
    expect(c()).toBe(1);

    delete s.drop;
    const signals = signalsOf(s);
    expect(signals.has("drop")).toBe(false);
    expect(signals.has("keep")).toBe(true);
    expect(c()).toBe(1);
  });

  it("prunes idle tombstones deleted inside a batch", () => {
    const s = store<Record<string, number>>({ a: 1, b: 2 });
    batch(s, () => {
      delete s.a;
      delete s.b;
    });
    const signals = signalsOf(s);
    expect(signals.has("a")).toBe(false);
    expect(signals.has("b")).toBe(false);
    expect(s.getState()).toEqual({});
  });

  it("still notifies computed readers when a depended key is deleted in a batch", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => ("a" in s ? s.a : -1));
    expect(c()).toBe(1);

    batch(s, () => {
      delete s.a;
    });
    expect(c()).toBe(-1);
    s.a = 7;
    expect(c()).toBe(7);
  });
});
