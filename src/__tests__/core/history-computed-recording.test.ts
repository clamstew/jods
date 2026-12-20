/**
 * Regression tests for history recording after time travel on stores that
 * use computed() properties. (#201)
 */

import { describe, it, expect } from "vitest";
import { store, computed } from "../../index";
import { history } from "../../history";
import type { ComputedValue } from "../../computed";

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
  return { s, h };
}

function expectComputedAccurate(s: {
  price: number;
  total?: ComputedValue<number>;
}) {
  expect(s.total).toBe(s.price * 2);
}

describe("history recording after time travel with computed()", () => {
  describe("after back()", () => {
    it("records an unrelated top-level key write", () => {
      const { s, h } = createCart();
      h.back();
      expect(h.getCurrentIndex()).toBe(0);
      expect(s.other).toBe(0);
      expectComputedAccurate(s);

      s.other = 2;

      expect(h.getCurrentIndex()).toBe(1);
      expect(h.getEntries()).toHaveLength(2);
      expect(s.other).toBe(2);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records nested object writes", () => {
      const { s, h } = createCart();
      h.back();

      s.nested.x = 8;

      expect(h.getCurrentIndex()).toBe(1);
      expect(s.nested.x).toBe(8);
      expect(h.getEntries()[1].state.nested).toEqual({ x: 8 });
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records array push, element writes, and splice", () => {
      const { s, h } = createCart();
      h.back();

      s.items.push(3);
      expect(h.getCurrentIndex()).toBe(1);
      expect([...s.items]).toEqual([1, 2, 3]);

      s.items[0] = 9;
      expect(h.getCurrentIndex()).toBe(2);
      expect([...s.items]).toEqual([9, 2, 3]);

      s.items.splice(1, 1);
      expect(h.getCurrentIndex()).toBe(3);
      expect([...s.items]).toEqual([9, 3]);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records setState updates", () => {
      const { s, h } = createCart();
      h.back();

      s.setState({ other: 4, nested: { x: 5 } });

      expect(h.getCurrentIndex()).toBe(1);
      expect(s.other).toBe(4);
      expect(s.nested.x).toBe(5);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records computed-dependency writes and keeps total reactive", () => {
      const { s, h } = createCart();
      h.back();
      expect(s.price).toBe(10);
      expect(s.total).toBe(20);

      s.price = 5;
      expect(h.getCurrentIndex()).toBe(1);
      expect(s.total).toBe(10);

      s.other = 3;
      expect(h.getCurrentIndex()).toBe(2);
      expect(s.other).toBe(3);
      expect(s.total).toBe(10);
      expectComputedAccurate(s);
      h.destroy();
    });
  });

  describe("after forward()", () => {
    it("records unrelated, nested, array, and setState edits", () => {
      const { s, h } = createCart();
      s.other = 7;
      h.back();
      h.forward();
      expect(h.getCurrentIndex()).toBe(2);
      expect(s.other).toBe(7);
      expectComputedAccurate(s);

      s.other = 8;
      expect(h.getCurrentIndex()).toBe(3);

      s.nested.x = 11;
      expect(h.getCurrentIndex()).toBe(4);

      s.items.push(4);
      expect(h.getCurrentIndex()).toBe(5);
      s.items[1] = 6;
      expect(h.getCurrentIndex()).toBe(6);
      s.items.splice(0, 1);
      expect(h.getCurrentIndex()).toBe(7);

      s.setState({ other: 12 });
      expect(h.getCurrentIndex()).toBe(8);
      expect(s.other).toBe(12);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records computed-dependency writes and keeps total reactive", () => {
      const { s, h } = createCart();
      s.price = 4;
      h.back();
      h.forward();
      expect(s.price).toBe(4);
      expect(s.total).toBe(8);

      s.price = 6;
      expect(h.getCurrentIndex()).toBe(3);
      expect(s.total).toBe(12);

      s.nested.x = 2;
      expect(h.getCurrentIndex()).toBe(4);
      expect(s.total).toBe(12);
      expectComputedAccurate(s);
      h.destroy();
    });
  });

  describe("after travelTo()", () => {
    it("records unrelated, nested, array, and setState edits", () => {
      const { s, h } = createCart();
      s.nested.x = 3;
      s.items.push(3);
      h.travelTo(0);
      expect(h.getCurrentIndex()).toBe(0);
      expect(s.other).toBe(0);
      expect(s.nested.x).toBe(1);
      expect([...s.items]).toEqual([1, 2]);
      expectComputedAccurate(s);

      s.other = 2;
      expect(h.getCurrentIndex()).toBe(1);

      s.nested.x = 8;
      expect(h.getCurrentIndex()).toBe(2);

      s.items.push(9);
      expect(h.getCurrentIndex()).toBe(3);
      s.items[0] = 4;
      expect(h.getCurrentIndex()).toBe(4);
      s.items.splice(1, 1);
      expect(h.getCurrentIndex()).toBe(5);

      s.setState({ other: 15 });
      expect(h.getCurrentIndex()).toBe(6);
      expect(s.other).toBe(15);
      expectComputedAccurate(s);
      h.destroy();
    });

    it("records computed-dependency writes and keeps total reactive", () => {
      const { s, h } = createCart();
      s.price = 3;
      s.other = 9;
      h.travelTo(1);
      expect(h.getCurrentIndex()).toBe(1);
      expect(s.other).toBe(1);
      expect(s.price).toBe(10);
      expect(s.total).toBe(20);

      s.price = 7;
      expect(h.getCurrentIndex()).toBe(2);
      expect(s.total).toBe(14);

      s.other = 4;
      expect(h.getCurrentIndex()).toBe(3);
      expect(s.total).toBe(14);
      expectComputedAccurate(s);
      h.destroy();
    });
  });

  it("matches the issue reproduction: unrelated edits record immediately after back()", () => {
    const s = store<{
      price: number;
      other: number;
      nested: { x: number };
      total?: ComputedValue<number>;
    }>({ price: 10, other: 0, nested: { x: 1 } });
    s.total = computed(() => s.price * 2);

    const h = history(s);
    s.other = 1;
    expect(h.getCurrentIndex()).toBe(1);

    h.back();
    expect(h.getCurrentIndex()).toBe(0);

    s.other = 2;
    expect(h.getCurrentIndex()).toBe(1);
    s.nested.x = 8;
    expect(h.getCurrentIndex()).toBe(2);

    s.price = 5;
    expect(h.getCurrentIndex()).toBe(3);
    expect(s.total).toBe(10);

    s.other = 6;
    expect(h.getCurrentIndex()).toBe(4);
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
    h.back();
    expect(s.stats.total).toBe(20);

    s.other = 2;
    expect(h.getCurrentIndex()).toBe(1);
    expect(s.stats.total).toBe(20);

    s.price = 8;
    expect(h.getCurrentIndex()).toBe(2);
    expect(s.stats.total).toBe(16);

    s.other = 3;
    expect(h.getCurrentIndex()).toBe(3);
    expect(s.stats.total).toBe(16);
    h.destroy();
  });
});
