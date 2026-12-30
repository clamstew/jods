/**
 * Regression tests for json() freshness inside assign() subscribers (#218).
 * STORE_GEN must bump before notify so cached snapshots are not reused.
 */

import { describe, it, expect } from "vitest";
import { store, json, computed, onUpdate, flush } from "../../../index";
import { persist } from "../../../live";
import { history } from "../../../history";
import { assign, storeOf, subscribe } from "../../../core/store/engine";

describe("json() inside assign() subscribers (#218)", () => {
  it("returns the post-assign snapshot from subscribe()", () => {
    const s = store({ count: 0, label: "a" });
    json(s);

    let seen: unknown;
    subscribe(storeOf(s), () => {
        seen = json(s);
      }, true);

    assign(s, { count: 1 });
    flush();
    expect(seen).toEqual({ count: 1, label: "a" });
    expect(json(s)).toEqual({ count: 1, label: "a" });
  });

  it("returns the post-assign snapshot from onUpdate()", () => {
    const s = store({ count: 0 });
    json(s);

    let seen: unknown;
    onUpdate(s, () => {
      seen = json(s);
    });

    assign(s, { count: 1 });
    flush();
    expect(seen).toEqual({ count: 1 });
  });

  it("sees nested object replacements from assign()", () => {
    const s = store({ user: { name: "Ada", role: "dev" }, keep: { n: 1 } });
    json(s);

    let seen: unknown;
    subscribe(storeOf(s), () => {
        seen = json(s);
      }, true);

    assign(s, { user: { name: "Bea", role: "dev" } });
    flush();
    expect(seen).toEqual({
      user: { name: "Bea", role: "dev" },
      keep: { n: 1 },
    });
  });

  it("sees array replacements from assign()", () => {
    const s = store({ items: [1, 2], extra: { ok: true } });
    json(s);

    let seen: unknown;
    onUpdate(s, () => {
      seen = json(s);
    });

    assign(s, { items: [1, 2, 3] });
    flush();
    expect(seen).toEqual({ items: [1, 2, 3], extra: { ok: true } });
  });

  it("sees nested in-place object and array mutations after assign()", () => {
    const s = store({
      user: { name: "Ada" },
      items: [1, 2] as number[],
    });
    json(s);
    flush();

    const seen: unknown[] = [];
    subscribe(storeOf(s), () => {
        seen.push(json(s));
      }, true);
    flush();

    assign(s, { user: { name: "Bea" }, items: [1, 2] });
    flush();
    s.user.name = "Cy";
    flush();
    s.items.push(3);
    flush();

    expect(seen[0]).toEqual({ user: { name: "Bea" }, items: [1, 2] });
    expect(seen[seen.length - 1]).toEqual({
      user: { name: "Cy" },
      items: [1, 2, 3],
    });
    expect(json(s)).toEqual({ user: { name: "Cy" }, items: [1, 2, 3] });
  });

  it("keeps json() current across re-entrant subscriber writes", () => {
    const s = store({ count: 0, nested: { n: 0 } });
    json(s);

    const seen: Array<{ count: number; nested: { n: number } }> = [];
    let reentered = false;
    subscribe(storeOf(s), () => {
        seen.push(json(s) as { count: number; nested: { n: number } });
        if (!reentered && s.count === 1) {
          reentered = true;
          s.nested.n = 7;
          assign(s, { count: 2 });
        }
      }, true);

    assign(s, { count: 1 });

    flush();
    expect(seen[0]).toEqual({ count: 1, nested: { n: 0 } });
    expect(seen.some((snap) => snap.count === 2 && snap.nested.n === 7)).toBe(
      true
    );
    expect(json(s)).toEqual({ count: 2, nested: { n: 7 } });
  });

  it("does not notify or rebuild json() for an unchanged assign()", () => {
    const s = store({ count: 0, nested: { n: 1 } });
    const primed = json(s);

    let calls = 0;
    subscribe(storeOf(s), () => {
        calls += 1;
        json(s);
      }, true);

    assign(s, { count: 0 });
    flush();
    expect(calls).toBe(0);
    expect(json(s)).toBe(primed);
    expect(json(s)).toEqual({ count: 0, nested: { n: 1 } });
  });

  it("keeps computed() values fresh in json() during assign()", () => {
    const s = store({ price: 10, qty: 2, total: 0 as any });
    s.total = computed(() => s.price * s.qty);
    json(s);

    let seen: unknown;
    onUpdate(s, () => {
      seen = json(s);
    });

    assign(s, { qty: 3 });
    flush();
    expect(seen).toEqual({ price: 10, qty: 3, total: 30 });
    expect(s.total).toBe(30);
  });
});

it("persist() saves what assign(), undo(), redo() and travelTo() write", () => {
  const start = () => {
    const s = store({ count: 0, nested: { n: 1 }, items: [1] as number[], double: 0 as any });
    s.double = computed(() => s.count * 2);
    return s;
  };
  const s = start(), stop = persist(s, "history-persist"), h = history(s);
  const saved = () => {
    flush();
    const again = start();
    persist(again, "history-persist")();
    return json(again);
  };
  assign(s, { count: 1, nested: { n: 2 }, items: [1, 2] });
  h.flush();
  expect(saved()).toEqual({ count: 1, nested: { n: 2 }, items: [1, 2], double: 2 });
  assign(s, { count: 2, nested: { n: 3 }, items: [1, 2, 3] });
  expect(saved()).toEqual({ count: 2, nested: { n: 3 }, items: [1, 2, 3], double: 4 });
  h.undo();
  expect(saved()).toEqual({ count: 1, nested: { n: 2 }, items: [1, 2], double: 2 });
  h.redo();
  expect(saved()).toEqual({ count: 2, nested: { n: 3 }, items: [1, 2, 3], double: 4 });
  h.travelTo(0);
  expect(saved()).toEqual({ count: 0, nested: { n: 1 }, items: [1], double: 0 });
  h.destroy();
  stop();
  localStorage.clear();
});
