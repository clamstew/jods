/**
 * Regression tests for json() freshness inside assign() subscribers (#218).
 * STORE_GEN must bump before notify so cached snapshots are not reused.
 */

import { describe, it, expect, vi } from "vitest";
import { store, json, computed, onUpdate, flush } from "../../../index";
import { persist } from "../../../persist";
import { history } from "../../../history";
import { sync } from "../../../sync";
import { assign, storeOf, subscribe } from "../../../core/store/engine";

const waitForSave = () => new Promise((resolve) => setTimeout(resolve, 10));

const createMockStorage = () => {
  const storage: {
    data: Record<string, string>;
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
  } = {
    data: {} as Record<string, string>,
    getItem: vi.fn((key: string) => storage.data[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      storage.data[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete storage.data[key];
    }),
  };
  return storage;
};

function createTestSocket() {
  const socket = {
    send: vi.fn(),
    onmessage: null as ((event: { data: string }) => void) | null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    readyState: 1,
  };
  return socket;
}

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
        flush();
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

describe("persist and sync json() freshness after assign() (#218)", () => {
  it("saves fresh persist state after assign()", async () => {
    const storage = createMockStorage();
    const s = store({ count: 0, user: { name: "Ada" } });
    persist(storage, s, { key: "setstate-persist", debounceMs: 0 });
    json(s);

    assign(s, { count: 1, user: { name: "Bea" } });
    await waitForSave();

    expect(JSON.parse(storage.data["setstate-persist"])).toEqual({
      count: 1,
      user: { name: "Bea" },
    });
  });

  it("saves fresh persist state after history undo/redo/travelTo", async () => {
    const storage = createMockStorage();
    const s = store({
      count: 0,
      nested: { n: 1 },
      items: [1] as number[],
      double: 0 as any,
    });
    s.double = computed(() => s.count * 2);
    persist(storage, s, { key: "history-persist", debounceMs: 0 });
    const h = history(s);

    assign(s, { count: 1, nested: { n: 2 }, items: [1, 2] });
    h.flush();
    assign(s, { count: 2, nested: { n: 3 }, items: [1, 2, 3] });
    await waitForSave();
    expect(JSON.parse(storage.data["history-persist"]).count).toBe(2);

    h.undo();
    await waitForSave();
    expect(s.count).toBe(1);
    expect(JSON.parse(storage.data["history-persist"])).toMatchObject({
      count: 1,
      nested: { n: 2 },
      items: [1, 2],
    });

    h.redo();
    await waitForSave();
    expect(s.count).toBe(2);
    expect(JSON.parse(storage.data["history-persist"]).count).toBe(2);

    h.travelTo(0);
    await waitForSave();
    expect(s.count).toBe(0);
    expect(JSON.parse(storage.data["history-persist"])).toMatchObject({
      count: 0,
      nested: { n: 1 },
      items: [1],
    });
    expect(s.double).toBe(0);
    h.destroy();
  });

  it("sends a fresh sync diff with throttle: 0 during assign()", () => {
    const s = store({ count: 0, items: [1] as number[] });
    const socket = createTestSocket();
    json(s);
    const stop = sync(socket as any, s, { throttle: 0 });

    assign(s, { count: 4, items: [1, 9] });

    flush();
    expect(socket.send).toHaveBeenCalled();
    const sent = JSON.parse(socket.send.mock.calls[0][0]);
    flush();
    expect(sent.changes.count).toEqual(expect.objectContaining({ __new: 4 }));
    expect(json(s)).toEqual({ count: 4, items: [1, 9] });
    stop();
  });
});
