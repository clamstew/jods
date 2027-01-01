/**
 * Accessor-free Node.get / Node.set fast path. Each case is a store write or
 * read that must keep the same result as the descriptor path.
 */
import { describe, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../../index";
import { bare } from "../../../core/store/engine";

describe("plain own data properties", () => {
  it("writes and reads an existing key, and skips a same-value write", () => {
    const s: any = store({ n: 1, row: { label: "a" } });
    const seen: number[] = [];
    onUpdate(s, () => seen.push(s.n, s.row.label.length));
    s.n = 2;
    s.row.label = "ab";
    s.n = 2;
    flush();
    expect(s.n).toBe(2);
    expect(s.row.label).toBe("ab");
    expect(seen).toEqual([1, 1, 2, 2]);
  });

  it("adds a new key", () => {
    const s: any = store({ a: 1 });
    s.b = 2;
    expect(s.b).toBe(2);
    expect(Object.keys(s)).toEqual(["a", "b"]);
  });
});

describe("computed properties and accessors", () => {
  it("keeps a computed value read-only unless it has a setter", () => {
    const base = store({ n: 1 });
    const value: any = computed(() => base.n);
    value.set = vi.fn((v: number) => void (base.n = v));
    const s: any = store({ value, plain: 0 });
    s.value = 4;
    expect(value.set).toHaveBeenCalledWith(4);
    expect(s.value).toBe(4);
    const frozen: any = store({ value: computed(() => 1), plain: 0 });
    expect(() => {
      frozen.value = 2;
    }).toThrow(TypeError);
    expect(frozen.value).toBe(1);
  });

  it("runs an own getter and setter from the object literal", () => {
    let size = 1;
    const s = store({
      box: {
        get size() {
          return size;
        },
        set size(to: number) {
          size = to;
        },
      },
    });
    const seen: number[] = [];
    onUpdate(s, () => seen.push(s.box.size));
    s.box.size = 2;
    flush();
    expect(s.box.size).toBe(2);
    expect(seen).toEqual([1, 2]);
  });

  it("runs a setter defined with Object.defineProperty before wrapping", () => {
    const raw: any = { a: 1 };
    Object.defineProperty(raw, "b", {
      enumerable: true,
      configurable: true,
      get() {
        return this.a;
      },
      set(to: number) {
        this.a = to;
      },
    });
    const s: any = store({ box: raw });
    s.box.b = 7;
    expect(s.box.a).toBe(7);
    expect(s.box.b).toBe(7);
  });

  it("runs a getter added with Object.defineProperty through the proxy", () => {
    const s: any = store({ box: { n: 1 } });
    let stored = 1;
    Object.defineProperty(s.box, "n", {
      configurable: true,
      enumerable: true,
      get() {
        return stored;
      },
      set(v: number) {
        stored = v;
      },
    });
    s.box.n = 5;
    expect(s.box.n).toBe(5);
    expect(stored).toBe(5);
  });

  it("runs a setter added on the raw object after wrapping", () => {
    const s: any = store({ box: { n: 1 } });
    const raw = bare(s.box);
    let stored = 1;
    Object.defineProperty(raw, "n", {
      configurable: true,
      enumerable: true,
      get() {
        return stored;
      },
      set(v: number) {
        stored = v;
      },
    });
    const seen: number[] = [];
    onUpdate(s, () => seen.push(s.box.n));
    s.box.n = 2;
    flush();
    expect(stored).toBe(2);
    expect(s.box.n).toBe(2);
    expect(seen).toEqual([1, 2]);
  });
});

describe("non-writable, frozen, sealed, arrays, proto", () => {
  it("throws on a non-writable own property", () => {
    const s: any = store({ n: 1 });
    Object.defineProperty(bare(s), "n", { value: 1, writable: false, enumerable: true, configurable: true });
    expect(() => {
      s.n = 2;
    }).toThrow(TypeError);
    expect(s.n).toBe(1);
  });

  it("throws when a nested object is frozen after wrapping", () => {
    const s: any = store({ box: { n: 1 } });
    Object.freeze(s.box);
    expect(() => {
      s.box.n = 2;
    }).toThrow(TypeError);
    expect(s.box.n).toBe(1);
  });

  it("still writes frozen data that came in from outside, because the store copies it", () => {
    const s: any = store({ box: { n: 0 } });
    s.box = Object.freeze({ n: 1 });
    s.box.n = 2;
    expect(s.box.n).toBe(2);
    expect(json(s)).toEqual({ box: { n: 2 } });
  });

  it("refuses a new key on a sealed store", () => {
    const s: any = store({ a: 1 });
    Object.seal(s);
    expect(() => {
      s.b = 2;
    }).toThrow(TypeError);
    expect(json(s)).toEqual({ a: 1 });
  });

  it("writes an array index and length", () => {
    const s: any = store({ rows: [1, 2, 3] });
    s.rows[1] = 9;
    expect(s.rows[1]).toBe(9);
    s.rows.length = 1;
    expect(s.rows.length).toBe(1);
    expect([...s.rows]).toEqual([1]);
    s.rows[1] = 4;
    expect([...s.rows]).toEqual([1, 4]);
  });

  it("keeps __proto__ writes on the slow path", () => {
    const s: any = store({ a: 1 });
    s.__proto__ = { b: 2 };
    expect(s.a).toBe(1);
    expect(Object.getPrototypeOf(bare(s))).toEqual({ b: 2 });
  });

  it("invokes a prototype setter for a key that is not own", () => {
    const s: any = store({ a: 1 });
    let got: unknown;
    Object.defineProperty(Object.prototype, "zzAccFast", {
      configurable: true,
      set(v: unknown) {
        got = v;
      },
    });
    try {
      s.zzAccFast = 3;
      expect(got).toBe(3);
    } finally {
      delete (Object.prototype as any).zzAccFast;
    }
  });
});

describe("a write does not make a reader follow every key", () => {
  it("does not re-run a reader of nested keys when another root key is deleted, even if that reader also assigned", () => {
    const s: any = store({ b: 0, o: { x: 1, z: { k: 0 } } });
    let runs = 0;
    onUpdate(s, () => {
      runs++;
      Object.keys(s.o);
      Object.assign(s, { a: 1, b: null });
    });
    expect(runs).toBe(1);
    delete s.b;
    flush();
    expect(runs).toBe(1);
    expect(s.b).toBeUndefined();
  });
});

describe("Symbol keys stay non-reactive", () => {
  it("stores a Symbol write without notifying a reader of a string key", () => {
    const tag = Symbol("tag");
    const s: any = store({ a: 1 });
    const seen: number[] = [];
    onUpdate(s, () => seen.push(s.a));
    s[tag] = 7;
    flush();
    expect(s[tag]).toBe(7);
    expect(seen).toEqual([1]);
    s.a = 2;
    flush();
    expect(seen).toEqual([1, 2]);
  });
});
