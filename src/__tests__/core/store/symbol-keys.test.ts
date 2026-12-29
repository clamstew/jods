/**
 * Symbol keys sit outside JSON state, so they are not reactive.
 * The Symbol-only onUpdate/subscribe cases, the key-set cases, and the key
 * generation case fail on main at 4301b3e1b. The others keep current behavior.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../../index";
import { history } from "../../../history";
import { persist } from "../../../persist";
import { NODE } from "../../../core/store/engine";
import { resetBatchState } from "../../../test/engineTestUtils";

afterEach(resetBatchState);

const tag = Symbol("tag");

describe("Symbol keys are not reactive", () => {
  it("still stores and reads a Symbol value, including NODE", () => {
    const s = store({ a: 1 }) as any;
    s[tag] = 7;
    expect(s[tag]).toBe(7);
    expect(s[NODE]).toBeTruthy();
    expect(s[NODE].s.x).toBe(s[NODE]);
    delete s[tag];
    expect(s[tag]).toBeUndefined();
    expect(s.a).toBe(1);
  });

  it("does not re-run computed() for a Symbol write, mixed or Symbol-only", () => {
    const s = store({ a: 1 }) as any;
    s[tag] = 0;
    let mixed = 0;
    let only = 0;
    const both = computed(() => (mixed++, s.a + s[tag]));
    const just = computed(() => (only++, s[tag]));
    expect(both()).toBe(1);
    expect(just()).toBe(0);
    s[tag] = 4;
    expect(both()).toBe(1);
    expect(just()).toBe(0);
    expect([mixed, only]).toEqual([1, 1]);
    s.a = 2;
    expect(both()).toBe(6);
    expect(mixed).toBe(2);
  });

  it("does not treat a Symbol-only onUpdate() as reading nothing", () => {
    const s = store({ a: 1 }) as any;
    s[tag] = 0;
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(s[tag]);
    });
    s[tag] = 1;
    s.a = 2;
    flush();
    expect(seen).toEqual([0]);
  });

  it("does not treat a Symbol-only subscribe() as reading nothing", () => {
    const s = store({ a: 1 }) as any;
    s[tag] = 0;
    let runs = 0;
    onUpdate(s, () => {
      runs++;
      void s[tag];
    });
    s[tag] = 1;
    s.a = 2;
    flush();
    expect(runs).toBe(1);
  });

  it("still follows the whole store when onUpdate() reads nothing", () => {
    const s = store({ a: 1 }) as any;
    const fn = vi.fn();
    onUpdate(s, fn);
    s.a = 2;
    flush();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("tracks only the string keys from the latest run, matching computed()", () => {
    const s = store({ a: 1, b: 0 }) as any;
    s[tag] = 0;
    let mode = 0;
    let runs = 0;
    onUpdate(s, () => {
      runs++;
      if (mode) void s[tag];
      else void s.a;
    });
    mode = 1;
    s.a = 2;
    flush();
    expect(runs).toBe(2);
    s.a = 3;
    s.b = 1;
    s[tag] = 1;
    flush();
    expect(runs).toBe(2);

    let cMode = 0;
    let cRuns = 0;
    const t = store({ a: 1, b: 0 }) as any;
    t[tag] = 0;
    const c = computed(() => {
      cRuns++;
      return cMode ? t[tag] : t.a;
    });
    flush();
    expect(c()).toBe(1);
    cMode = 1;
    t.a = 2;
    flush();
    expect(c()).toBe(0);
    expect(cRuns).toBe(2);
    t.a = 3;
    t.b = 1;
    t[tag] = 1;
    flush();
    expect(c()).toBe(0);
    expect(cRuns).toBe(2);
  });

  it("keeps a string key when the latest run reads that key and a Symbol", () => {
    const s = store({ a: 1 }) as any;
    s[tag] = 0;
    let runs = 0;
    onUpdate(s, () => {
      runs++;
      void s.a;
      void s[tag];
    });
    s.a = 2;
    flush();
    expect(runs).toBe(2);
    s[tag] = 1;
    flush();
    expect(runs).toBe(2);
  });

  it("still follows the whole store when the only read is String(state) or a well-known Symbol", () => {
    const cases: Array<(s: any) => void> = [
      (s) => void String(s),
      (s) => void s[Symbol.toPrimitive],
      (s) => void s[Symbol.toStringTag],
      (s) => void s[Symbol.iterator],
      (s) => void s[Symbol.asyncIterator],
    ];
    for (const read of cases) {
      const s = store({ a: 1 }) as any;
      let runs = 0;
      onUpdate(s, () => {
        runs++;
        read(s);
      });
      s.a = 2;
      flush();
      expect(runs).toBe(2);
    }
  });

  it("does not wake Object.keys, in, or a spread when a Symbol key is added or deleted", () => {
    const s = store({ a: 1, nested: { b: 1 } }) as any;
    let keys = 0;
    let has = 0;
    let spread = 0;
    const keysC = computed(() => (keys++, Object.keys(s).join()));
    const hasC = computed(() => (has++, tag in s.nested));
    const spreadC = computed(() => (spread++, Object.keys({ ...s.nested }).join()));
    keysC();
    hasC();
    spreadC();
    s[tag] = 1;
    s.nested[tag] = 1;
    expect([keysC(), hasC(), spreadC()]).toEqual(["a,nested", false, "b"]);
    expect([keys, has, spread]).toEqual([1, 1, 1]);
    delete s[tag];
    delete s.nested[tag];
    expect([keys, has, spread]).toEqual([1, 1, 1]);
    s.c = 3;
    expect(keysC()).toBe("a,nested,c");
    expect(keys).toBe(2);
  });

  it("does not bump the key generation when a Symbol key is added or deleted", () => {
    const s = store({ a: 1 }) as any;
    const k0 = s[NODE].k;
    s[tag] = 1;
    s[tag] = 2;
    delete s[tag];
    expect(s[NODE].k).toBe(k0);
    s.b = 2;
    expect(s[NODE].k).toBe(k0 + 1);
  });

  it("still wakes key-set readers and getState() for string keys", () => {
    const s = store({ a: 1 }) as any;
    let keys = 0;
    let gs = 0;
    const keysC = computed(() => (keys++, Object.keys(s).join()));
    onUpdate(s, () => {
      gs++;
      json(s);
    });
    keysC();
    s.b = 2;
    flush();
    expect(keysC()).toBe("a,b");
    expect(keys).toBe(2);
    expect(gs).toBe(2);
    delete s.b;
    flush();
    expect(keysC()).toBe("a");
    expect(keys).toBe(3);
    expect(gs).toBe(3);
  });

  it("json() still omits Symbol keys", () => {
    const s = store({ a: 1 }) as any;
    s[tag] = 9;
    expect(json(s)).toEqual({ a: 1 });
  });
});

describe("history, persist, and a Symbol write", () => {
  it("history does not record a Symbol-only write, and undo of a string write keeps the Symbol", async () => {
    const s = store({ a: 1 }) as any;
    const h = history(s);
    s[tag] = 9;
    await Promise.resolve();
    h.flush();
    flush();
    expect(h.canUndo).toBe(false);
    s.a = 2;
    await Promise.resolve();
    h.flush();
    flush();
    expect(h.canUndo).toBe(true);
    h.undo();
    flush();
    expect(s.a).toBe(1);
    expect(s[tag]).toBe(9);
    h.destroy();
  });

  it("persist still saves string keys and ignores Symbol keys", async () => {
    const mem: Record<string, string> = {};
    const storage = {
      getItem: (k: string) => mem[k] ?? null,
      setItem: (k: string, v: string) => {
        mem[k] = v;
      },
      removeItem: (k: string) => {
        delete mem[k];
      },
    };
    const s = store({ a: 1 }) as any;
    const stop = persist(storage, s, { key: "sym-keys", debounceMs: 0 });
    s[tag] = 3;
    s.a = 2;
    await vi.waitFor(() => {
      expect(JSON.parse(mem["sym-keys"] || "{}").a).toBe(2);
    });
    const saved = JSON.parse(mem["sym-keys"]);
    flush();
    expect(saved.a).toBe(2);
    expect(Object.keys(saved).some((k) => k.startsWith("Symbol("))).toBe(false);
    if (typeof stop === "function") stop();
    else await stop.then((fn: () => void) => fn());
  });
});
