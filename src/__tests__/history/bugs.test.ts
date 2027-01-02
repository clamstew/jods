/** Regression tests for change-based undo (#630 Step 1). */
import { describe, expect, it } from "vitest";
import { store, flush } from "../../index";
import { history } from "../../history";

describe("change-based undo regressions", () => {
  it("undoes and redoes replacing a Map or a Set", () => {
    const first = new Map([[1, "Ada"]]);
    const second = new Map([[1, "Grace"]]);
    const tags = new Set(["a"]);
    const other = new Set(["b"]);
    const s: any = store({ names: first, tags, n: 0 });
    const h = history(s);

    s.names = second;
    h.flush();
    flush();
    expect(s.names).toBe(second);
    h.undo();
    flush();
    expect(s.names).toBe(first);
    expect(s.names.get(1)).toBe("Ada");
    h.redo();
    flush();
    expect(s.names).toBe(second);
    expect(s.names.get(1)).toBe("Grace");

    s.tags = other;
    h.flush();
    h.undo();
    flush();
    expect(s.tags).toBe(tags);
    expect([...s.tags]).toEqual(["a"]);
    h.redo();
    flush();
    expect(s.tags).toBe(other);
    expect([...s.tags]).toEqual(["b"]);

    s.names = 1 as any;
    h.flush();
    h.undo();
    flush();
    expect(s.names).toBe(second);
  });

  it("undoes a Map whose contents changed by replacement of the value", () => {
    const s: any = store({ names: new Map([[1, "Ada"]]) });
    const h = history(s);
    s.names = new Map([[1, "Ada"], [2, "Grace"]]);
    h.undo();
    flush();
    expect([...s.names]).toEqual([[1, "Ada"]]);
    h.redo();
    flush();
    expect([...s.names]).toEqual([[1, "Ada"], [2, "Grace"]]);
  });

  it("undoes and redoes when the store holds a BigInt, on the changed key or a sibling", () => {
    const s: any = store({ n: 1n, count: 0 });
    const h = history(s);

    s.count = 1;
    h.flush();
    s.count = 2;
    h.undo();
    flush();
    expect(s.count).toBe(1);
    expect(s.n).toBe(1n);
    h.undo();
    flush();
    expect(s.count).toBe(0);
    h.redo();
    flush();
    expect(s.count).toBe(1);

    s.n = 2n;
    h.flush();
    flush();
    expect(s.n).toBe(2n);
    h.undo();
    flush();
    expect(s.n).toBe(1n);
    h.redo();
    flush();
    expect(s.n).toBe(2n);
  });

  it("destroy() is safe when history is inactive", () => {
    const s = store({ count: 0 });
    const h = history(s, { active: false });
    flush();
    expect(() => h.destroy()).not.toThrow();
    s.count = 1;
    h.undo();
    flush();
    expect(s.count).toBe(1);
  });

  it("undoes adding a key whose value is undefined, and redo puts it back", () => {
    const s: any = store({ a: 1 });
    const h = history(s);
    s.b = undefined;
    flush();
    expect(Object.hasOwn(s, "b")).toBe(true);
    expect(s.b).toBeUndefined();
    h.undo();
    flush();
    expect(Object.hasOwn(s, "b")).toBe(false);
    expect(jsonKeys(s)).toEqual(["a"]);
    h.redo();
    flush();
    expect(Object.hasOwn(s, "b")).toBe(true);
    expect(s.b).toBeUndefined();
  });

  it("a Date in the store does not make a turn that ends where it started into a step", () => {
    const s = store({ d: new Date(1000), count: 0 });
    const h = history(s);
    s.count = 1;
    s.count = 0;
    h.flush();
    flush();
    expect([h.canUndo, h.currentIndex]).toEqual([false, 0]);
  });

  it("records NaN, Infinity, and a replaced RegExp, and undo puts the old value back", () => {
    const s: any = store({ x: null, r: /a/ });
    const h = history(s);
    s.x = NaN;
    h.flush();
    flush();
    expect(h.canUndo).toBe(true);
    h.undo();
    flush();
    expect(s.x).toBe(null);

    s.x = Infinity;
    h.flush();
    h.undo();
    flush();
    expect(s.x).toBe(null);

    s.x = -Infinity;
    h.flush();
    h.undo();
    flush();
    expect(s.x).toBe(null);

    s.r = /b/;
    h.flush();
    flush();
    expect(s.r.source).toBe("b");
    h.undo();
    flush();
    expect(s.r.source).toBe("a");
    h.redo();
    flush();
    expect(s.r.source).toBe("b");
  });

  it("records a change from 0 to -0", () => {
    const s = store({ x: 0 });
    const h = history(s);
    s.x = -0;
    h.flush();
    flush();
    expect(h.canUndo).toBe(true);
    h.undo();
    flush();
    expect(Object.is(s.x, 0)).toBe(true);
  });
});

const jsonKeys = (s: object) => Object.keys(s);
