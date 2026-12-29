/**
 * Regression tests for history recording after time travel on stores that
 * use computed() properties. (#201)
 */

import { describe, it, expect } from "vitest";
import { store, computed, flush } from "../../index";
import { history } from "../../history";
import type { ComputedValue } from "../../computed";
import { assign } from "../../core/store/engine";

interface CartState {
  price: number;
  other: number;
  nested: { x: number };
  items: number[];
  total?: ComputedValue<number>;
}

function createCart() {
  const s = store<CartState>({
    price: 10,
    other: 0,
    nested: { x: 1 },
    items: [1, 2],
  });
  s.total = computed(() => s.price * 2);
  const h = history(s);
  s.other = 1;
  h.flush();
  return { s, h };
}

function expectComputedAccurate(s: {
  price: number;
  total?: ComputedValue<number>;
}) {
  expect(s.total).toBe(s.price * 2);
}

describe("history recording after time travel with computed()", () => {
  describe("after undo()", () => {
    it("records an unrelated top-level key write", () => {
      const { s, h } = createCart();
      h.undo();
      expect(h.currentIndex).toBe(0);
      expect(s.other).toBe(0);
      expectComputedAccurate(s);

      s.other = 2;
      h.flush();

      expect(h.currentIndex).toBe(1);
            expect(s.other).toBe(2);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records nested object writes", () => {
      const { s, h } = createCart();
      h.undo();

      s.nested.x = 8;
      h.flush();

      expect(h.currentIndex).toBe(1);
      expect(s.nested.x).toBe(8);
      expect(s.nested.x).toBe(8);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records array push, element writes, and splice", () => {
      const { s, h } = createCart();
      h.undo();

      s.items.push(3);
      h.flush();
      expect(h.currentIndex).toBe(1);
      expect([...s.items]).toEqual([1, 2, 3]);

      s.items[0] = 9;
      h.flush();
      expect(h.currentIndex).toBe(2);
      expect([...s.items]).toEqual([9, 2, 3]);

      s.items.splice(1, 1);
      h.flush();
      expect(h.currentIndex).toBe(3);
      expect([...s.items]).toEqual([9, 3]);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records assign updates", () => {
      const { s, h } = createCart();
      h.undo();

      assign(s, { other: 4, nested: { x: 5 } });
      h.flush();

      expect(h.currentIndex).toBe(1);
      expect(s.other).toBe(4);
      expect(s.nested.x).toBe(5);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records computed-dependency writes and keeps total reactive", () => {
      const { s, h } = createCart();
      h.undo();
      expect(s.price).toBe(10);
      expect(s.total).toBe(20);

      s.price = 5;
      h.flush();
      expect(h.currentIndex).toBe(1);
      expect(s.total).toBe(10);

      s.other = 3;
      h.flush();
      expect(h.currentIndex).toBe(2);
      expect(s.other).toBe(3);
      expect(s.total).toBe(10);
      expectComputedAccurate(s);
      h.destroy();
    });
  });

  describe("after redo()", () => {
    it("records unrelated, nested, array, and assign edits", () => {
      const { s, h } = createCart();
      s.other = 7;
      h.undo();
      h.redo();
      expect(h.currentIndex).toBe(2);
      expect(s.other).toBe(7);
      expectComputedAccurate(s);

      s.other = 8;
      h.flush();
      expect(h.currentIndex).toBe(3);

      s.nested.x = 11;
      h.flush();
      expect(h.currentIndex).toBe(4);

      s.items.push(4);
      h.flush();
      expect(h.currentIndex).toBe(5);
      s.items[1] = 6;
      h.flush();
      expect(h.currentIndex).toBe(6);
      s.items.splice(0, 1);
      h.flush();
      expect(h.currentIndex).toBe(7);

      assign(s, { other: 12 });
      h.flush();
      expect(h.currentIndex).toBe(8);
      expect(s.other).toBe(12);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records computed-dependency writes and keeps total reactive", () => {
      const { s, h } = createCart();
      s.price = 4;
      h.undo();
      h.redo();
      expect(s.price).toBe(4);
      expect(s.total).toBe(8);

      s.price = 6;
      h.flush();
      expect(h.currentIndex).toBe(3);
      expect(s.total).toBe(12);

      s.nested.x = 2;
      h.flush();
      expect(h.currentIndex).toBe(4);
      expect(s.total).toBe(12);
      expectComputedAccurate(s);
      h.destroy();
    });
  });

  describe("after travelTo()", () => {
    it("records unrelated, nested, array, and assign edits", () => {
      const { s, h } = createCart();
      s.nested.x = 3;
      h.flush();
      s.items.push(3);
      h.travelTo(0);
      expect(h.currentIndex).toBe(0);
      expect(s.other).toBe(0);
      expect(s.nested.x).toBe(1);
      expect([...s.items]).toEqual([1, 2]);
      expectComputedAccurate(s);

      s.other = 2;
      h.flush();
      expect(h.currentIndex).toBe(1);

      s.nested.x = 8;
      h.flush();
      expect(h.currentIndex).toBe(2);

      s.items.push(9);
      h.flush();
      expect(h.currentIndex).toBe(3);
      s.items[0] = 4;
      h.flush();
      expect(h.currentIndex).toBe(4);
      s.items.splice(1, 1);
      h.flush();
      expect(h.currentIndex).toBe(5);

      assign(s, { other: 15 });
      h.flush();
      expect(h.currentIndex).toBe(6);
      expect(s.other).toBe(15);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records computed-dependency writes and keeps total reactive", () => {
      const { s, h } = createCart();
      s.price = 3;
      h.flush();
      s.other = 9;
      h.travelTo(1);
      expect(h.currentIndex).toBe(1);
      expect(s.other).toBe(1);
      expect(s.price).toBe(10);
      expect(s.total).toBe(20);

      s.price = 7;
      h.flush();
      expect(h.currentIndex).toBe(2);
      expect(s.total).toBe(14);

      s.other = 4;
      h.flush();
      expect(h.currentIndex).toBe(3);
      expect(s.total).toBe(14);
      expectComputedAccurate(s);
      h.destroy();
    });
  });

  it("matches the issue reproduction: unrelated edits record immediately after undo()", () => {
    const s = store<{
      price: number;
      other: number;
      nested: { x: number };
      total?: ComputedValue<number>;
    }>({ price: 10, other: 0, nested: { x: 1 } });
    s.total = computed(() => s.price * 2);

    const h = history(s);
    s.other = 1;
    h.flush();
    flush();
    expect(h.currentIndex).toBe(1);

    h.undo();
    flush();
    expect(h.currentIndex).toBe(0);

    s.other = 2;
    h.flush();
    flush();
    expect(h.currentIndex).toBe(1);
    s.nested.x = 8;
    h.flush();
    flush();
    expect(h.currentIndex).toBe(2);

    s.price = 5;
    h.flush();
    flush();
    expect(h.currentIndex).toBe(3);
    expect(s.total).toBe(10);

    s.other = 6;
    h.flush();
    flush();
    expect(h.currentIndex).toBe(4);
    expectComputedAccurate(s);
    h.destroy();
  });

  it("keeps nested computed properties reactive after travel and later edits", () => {
    const s = store({
      price: 10,
      other: 0,
      stats: {} as { total?: ComputedValue<number> },
    });
    s.stats.total = computed(() => s.price * 2);
    const h = history(s);

    s.other = 1;
    h.undo();
    flush();
    expect(s.stats.total).toBe(20);

    s.other = 2;
    h.flush();
    flush();
    expect(h.currentIndex).toBe(1);
    expect(s.stats.total).toBe(20);

    s.price = 8;
    h.flush();
    flush();
    expect(h.currentIndex).toBe(2);
    expect(s.stats.total).toBe(16);

    s.other = 3;
    h.flush();
    flush();
    expect(h.currentIndex).toBe(3);
    expect(s.stats.total).toBe(16);
    h.destroy();
  });
});
