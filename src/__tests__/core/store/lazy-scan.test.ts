import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { store, onUpdate, flush } from "../../../index";
import { debug } from "../../../utils/debug";
import { storeOf, top } from "../../../core/store/engine";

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

describe("lazy initial scan retries after an error", () => {
  const error = new Error("inspection failed");

  const fixture = (trap: "get" | "ownKeys" | "getOwnPropertyDescriptor" = "ownKeys") => {
    let armed = false;
    const proxy = new Proxy(
      { value: Object.freeze({ count: 1 }) },
      {
        [trap](target: any, ...args: any[]) {
          if (armed) throw error;
          return (Reflect as any)[trap](target, ...args);
        },
      }
    );
    const before = Object.freeze({ nested: Object.freeze({ count: 1 }) });
    const after = Object.freeze({ nested: Object.freeze({ count: 2 }) });
    const innerFirst = store({ count: 1 });
    const innerLast = store({ count: 1 });
    const s = store({
      safe: 0,
      before: before as { nested: { count: number } },
      innerFirst,
      proxy: proxy as { value: { count: number } },
      after: after as { nested: { count: number } },
      innerLast,
    });
    armed = true;
    return {
      s,
      before,
      after,
      proxy,
      innerFirst,
      innerLast,
      disarm() {
        armed = false;
      },
    };
  };

  const initialized = (f: ReturnType<typeof fixture>) => {
    const raw = storeOf(f.s)!.x.o;
    expect(storeOf(f.s)!.r).toBe(0);
    expect(raw.before).not.toBe(f.before);
    expect(raw.after).not.toBe(f.after);
    expect(Object.isFrozen(raw.before.nested)).toBe(false);
    expect(Object.isFrozen(raw.after.nested)).toBe(false);
    expect(Object.isFrozen(raw.proxy.value)).toBe(false);
    f.s.before.nested.count = 10;
    f.s.after.nested.count = 20;
    expect(f.s.before.nested.count).toBe(10);
    expect(f.s.after.nested.count).toBe(20);
    expect(f.before.nested.count).toBe(1);
    expect(f.after.nested.count).toBe(2);

    expect(top(storeOf(f.innerFirst)!)).toBe(top(storeOf(f.s)!));
    expect(top(storeOf(f.innerLast)!)).toBe(top(storeOf(f.s)!));
  };

  it.each(["get", "ownKeys", "getOwnPropertyDescriptor"] as const)(
    "keeps throwing on each interaction while %s throws, then fully initializes",
    (trap) => {
      const f = fixture(trap);
      const { s } = f;
      const interactions = [
        () => s.safe,
        () => {
          s.safe = 1;
        },
        () => delete (s as any).safe,
        () => "safe" in s,
        () => Object.keys(s),
        () => Object.getOwnPropertyDescriptor(s, "safe"),
        () => onUpdate(s, () => {}),
      ];
      for (const interact of interactions) expect(interact).toThrow(error);

      f.disarm();
      // Subscribe first, without reading the nested stores.
      let hits = 0;
      const off = onUpdate(s, () => {
        hits++;
      });
      expect(hits).toBe(1);
      initialized(f);
      flush();
      hits = 0;
      f.innerLast.count++;
      flush();
      expect(hits).toBeGreaterThan(0);
      f.innerFirst.count++;
      const previous = hits;
      flush();
      expect(hits).toBeGreaterThan(previous);
      off();
    }
  );

  it("keeps the next direct access throwing after a subscriber flush catches the error", () => {
    const driver = store({ count: 0 });
    const f = fixture();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let first = true;
    const off = onUpdate(driver, () => {
      void driver.count;
      if (first) {
        first = false;
        return;
      }
      void f.s.safe;
    });
    let otherRuns = 0;
    const offOther = onUpdate(driver, () => {
      void driver.count;
      otherRuns++;
    });
    try {
      driver.count = 1;
      flush();
      expect(errorSpy).toHaveBeenCalledWith(error);
      expect(otherRuns).toBeGreaterThan(1);
      expect(() => f.s.safe).toThrow(error);
      expect(() => {
        f.s.safe = 2;
      }).toThrow(error);

      f.disarm();
      expect(f.s.safe).toBe(0);
      initialized(f);
    } finally {
      off();
      offOther();
      errorSpy.mockRestore();
    }
  });

  it("keeps the next direct access throwing after the initial onUpdate callback throws", () => {
    const driver = store({ count: 0 });
    const f = fixture();
    expect(() =>
      onUpdate(driver, () => {
        void f.s.safe;
      })
    ).toThrow(error);
    expect(() => f.s.safe).toThrow(error);
    f.disarm();
    expect(f.s.safe).toBe(0);
    initialized(f);
  });

  it("handles a store that contains itself without repeated inspection", () => {
    const holder: any = {};
    const s: any = store({ holder });
    holder.self = s;
    expect(() => Object.keys(s)).not.toThrow();
    expect(s.holder.self).toBe(s);
    expect(storeOf(s)!.r).toBe(0);

    const later: any = store({ count: 0 });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      later.self = later;
      expect(later.self).toBe(later);
    } finally {
      warn.mockRestore();
    }
  });

  it("handles a cycle through nested stores and retries it after a failure", () => {
    let armed = false;
    const proxy = new Proxy(
      { value: 1 },
      {
        ownKeys(target) {
          if (armed) throw error;
          return Reflect.ownKeys(target);
        },
      }
    );
    // Link the stores before either one is read. Connecting raw objects avoids
    // the development checks that initializing one store would trigger.
    const holder: any = { proxy };
    const back: any = {};
    const a = store({ holder });
    const b = store({ back });
    holder.b = b;
    back.a = a;
    armed = true;

    expect(() => Object.keys(a)).toThrow(error);
    expect(() => Object.keys(a)).toThrow(error);
    expect(() => Object.keys(b)).toThrow(error);

    armed = false;
    expect(() => Object.keys(a)).not.toThrow();
    expect(storeOf(a)!.r).toBe(0);
    expect(storeOf(b)!.r).toBe(0);
    expect(top(storeOf(a)!)).toBe(top(storeOf(b)!));
  });

  it("lets a proxy trap read the store being inspected without inspecting it again", () => {
    let s: any;
    let calls = 0;
    let recursive = false;
    const proxy = new Proxy(
      { value: 1 },
      {
        ownKeys(target) {
          calls++;
          if (!recursive && s) {
            recursive = true;
            try {
              void s.safe;
            } finally {
              recursive = false;
            }
          }
          return Reflect.ownKeys(target);
        },
      }
    );
    s = store({ safe: 1, proxy });
    calls = 0;
    expect(s.safe).toBe(1);
    expect(storeOf(s)!.r).toBe(0);
    const completed = calls;
    expect(completed).toBeGreaterThan(0);
    expect(s.safe).toBe(1);
    expect(calls).toBe(completed);
  });
});
