import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onUpdate, store, flush } from "../../index";
import { batch } from "../../batch";
import { history } from "../../history";
import { persist } from "../../persist/local";

const stops: (() => void)[] = [];
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
  localStorage.clear();
  flush();
});

const start = () => ({ items: [] as any[], nextId: 1, info: { by: "me" } });
const other = { items: [{ id: 1, text: "Milk" }], nextId: 2, info: { by: "you" }, extra: true };

/** A store that is saved and has undo, and what another tab saves. */
const app = (options = {}) => {
  const s: any = store<any>(start());
  stops.push(persist(s, "todos"));
  flush();
  const h = history(s, options);
  stops.push(() => h.destroy());
  flush();
  return { s, h };
};
const otherTab = (value: unknown) => {
  localStorage.setItem("todos", JSON.stringify(value));
  window.dispatchEvent(new StorageEvent("storage", { key: "todos", storageArea: localStorage }));
  flush();
};

describe("one change from another tab is one undo step (#461)", () => {
  it("undo and redo take back all of it", () => {
    const { s, h } = app();
    otherTab(other);
    expect(h.currentIndex).toBe(1);
    h.undo();
    expect(JSON.parse(JSON.stringify(s))).toEqual(start());
    h.redo();
    expect(JSON.parse(JSON.stringify(s))).toEqual(other);
  });

  it("a key that is deleted there belongs to it too", () => {
    const { s, h } = app();
    otherTab(other);
    h.flush();
    otherTab({ ...start(), nextId: 3 });
    expect(h.currentIndex).toBe(2);
    h.undo();
    expect(s.extra).toBe(true);
    expect(s.nextId).toBe(2);
  });

  it("your own next change is a step of its own", () => {
    const { s, h } = app();
    otherTab(other);
    h.flush();
    s.nextId = 3;
    h.flush();
    otherTab({ ...other, items: [] });
    h.flush();
    s.nextId = 4;
    expect([s.items.length, s.nextId, h.currentIndex]).toEqual([0, 4, 4]);
    h.undo();
    expect([s.items.length, s.nextId]).toEqual([0, 3]);
  });

  it("readers of the history and of the store see the step", () => {
    const { s, h } = app();
    const seen: unknown[] = [];
    stops.push(onUpdate(s, () => void seen.push([s.items.length, s.nextId, h.canUndo])));
    otherTab(other);
    flush();
    expect(seen.at(-1)).toEqual([1, 2, true]);
    h.undo();
    flush();
    expect(seen.at(-1)).toEqual([0, 1, false]);
  });

  it("the same with throttleMs", () => {
    const { s, h } = app({ throttleMs: 20 });
    otherTab(other);
    vi.advanceTimersByTime(20);
    expect(h.currentIndex).toBe(1);
    h.undo();
    expect(s.nextId).toBe(1);
  });

  it("a batch() that is open when it arrives stays one step", () => {
    const { s, h } = app();
    batch(s, () => {
      s.info.by = "both";
      otherTab(other);
      s.nextId = 5;
    });
    expect(h.currentIndex).toBe(1);
    expect(s.items.length).toBe(1);
    h.undo();
    expect(JSON.parse(JSON.stringify(s))).toEqual(start());
  });

  it("a subscriber that throws does not lose the step", () => {
    const { s, h } = app();
    stops.push(
      onUpdate(s, () => {
        if (s.nextId > 1) throw new Error("mine");
      })
    );
    otherTab(other);
    flush();
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(s.items.length).toBe(0);
  });

  it("a history that is destroyed in between gets no more entries", () => {
    const { s, h } = app();
    let then = 0;
    stops.push(
      onUpdate(s, () => {
        if (s.nextId !== 2) return;
        h.destroy();
        then = h.currentIndex;
      })
    );
    otherTab(other);
    flush();
    expect(s.nextId).toBe(2);
    // The values arrive together, so the step was whole when the app stopped the history.
    expect(JSON.parse(JSON.stringify(s))).toEqual(other);
    s.nextId = 3;
    flush();
    expect([then, h.currentIndex]).toEqual([1, 1]);
  });
});
