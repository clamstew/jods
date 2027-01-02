// A store that is saved and has undo: what another tab changes is no step here. undo() takes back only what was done in this tab
import { afterEach, describe, expect, it, vi } from "vitest";
import { flush, json, onUpdate } from "../../index";
import { history } from "../../history";
import { closeAll, device, later, open } from "../helpers/device";

afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const start = (): any => ({ items: [], nextId: 1, info: { by: "me" } });
/** The app in this tab, and in another one: `there()` changes something in it, and this one hears of it. */
const app = (options = {}) => {
  const d = device(), { s, hear } = open(d, start()), other = open(d, start()), h = history(s, options);
  later(() => h.destroy());
  const there = (change: (s: any) => void) => (flush(), other.hear(), change(other.s), flush(), hear());
  return { s, h, there };
};
const milk = (s: any) => {
  s.items.push({ id: 1, text: "Milk" });
  s.nextId = 2;
  s.info.by = "you";
  s.extra = true;
};

describe("a change from another tab (#461)", () => {
  it("is no step: there is nothing to take back here", () => {
    const { s, h, there } = app();
    there(milk);
    expect(json(s)).toEqual({ items: [{ id: 1, text: "Milk" }], nextId: 2, info: { by: "you" }, extra: true });
    expect([h.canUndo, h.currentIndex]).toEqual([false, 0]);
    there((s) => delete s.extra);
    expect([s.extra, h.canUndo]).toEqual([undefined, false]);
  });

  it("stays when your own steps before and after it are taken back, and put back", () => {
    const { s, h, there } = app();
    s.items.push({ id: 7, text: "Bread" });
    h.flush();
    there(milk);
    s.info.by = "me again";
    h.flush();
    expect(h.currentIndex).toBe(2);
    h.undo();
    expect([s.info.by, s.items.map((x: any) => x.id)]).toEqual(["you", [7, 1]]);
    h.undo();
    expect([s.items.map((x: any) => x.id), s.nextId, s.extra, h.canUndo]).toEqual([[1], 2, true, false]);
    h.redo();
    h.redo();
    expect([s.info.by, s.items.map((x: any) => x.id), h.canRedo]).toEqual(["me again", [7, 1], false]);
  });

  it("counts when it is later than yours: undo() leaves what you no longer have there", () => {
    const { s, h, there } = app();
    s.nextId = 5;
    s.info.by = "me, first";
    there((s) => (s.nextId = 9));
    h.undo();
    expect([s.nextId, s.info.by]).toEqual([9, "me"]);
  });

  it("is seen by who reads the store and the history", () => {
    const { s, h, there } = app(), seen: unknown[] = [];
    later(onUpdate(s, () => void seen.push([s.items.length, s.nextId, h.canUndo])));
    there(milk);
    expect(seen.at(-1)).toEqual([1, 2, false]);
    s.nextId = 3;
    flush();
    expect(seen.at(-1)).toEqual([1, 3, true]);
    h.undo();
    flush();
    expect(seen.at(-1)).toEqual([1, 2, false]);
  });

  it("does not end what is still open with throttleMs", () => {
    vi.useFakeTimers();
    const { s, h, there } = app({ throttleMs: 20 });
    s.nextId = 2;
    flush();
    there((s) => s.items.push({ id: 1 }));
    s.nextId = 3;
    flush();
    vi.advanceTimersByTime(20);
    expect(h.currentIndex).toBe(1);
    h.undo();
    expect([s.nextId, s.items.length]).toEqual([1, 1]);
  });

  it("a subscriber that throws does not lose it, nor the steps", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { s, h, there } = app();
    later(onUpdate(s, () => {
      if (s.nextId > 1) throw new Error("mine");
    }));
    there(milk);
    expect(s.items.length).toBe(1);
    s.info.by = "me";
    flush();
    h.undo();
    flush();
    expect([s.info.by, s.items.length]).toEqual(["you", 1]);
    expect(error).toHaveBeenCalled();
  });

  it("goes on after destroy()", () => {
    const { s, h, there } = app();
    s.nextId = 4;
    h.destroy();
    there((s) => s.items.push({ id: 1 }));
    expect([s.items.length, s.nextId, h.currentIndex]).toEqual([1, 4, 1]);
  });
});
