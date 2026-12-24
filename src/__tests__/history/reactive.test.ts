/**
 * Reactive history navigation state (#114).
 * Reading canUndo / canRedo / currentIndex tracks history updates.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { store, computed, onUpdate } from "../../index";
import { history } from "../../history";
import { batch } from "../../batch";
import { JodsElement, define } from "../../element";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

describe("jods/history reactive navigation", () => {
  it("exposes canUndo, canRedo, currentIndex, and entries", () => {
    const s = store({ count: 0 });
    const h = history(s);

    expect(h.currentIndex).toBe(0);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.entries).toBe(h.getEntries());
    expect(h.getCurrentIndex()).toBe(h.currentIndex);

    s.count = 1;
    expect(h.currentIndex).toBe(1);
    expect(h.canUndo).toBe(true);
    expect(h.canRedo).toBe(false);

    h.undo();
    expect(h.currentIndex).toBe(0);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(true);

    h.redo();
    expect(h.canRedo).toBe(false);

    h.undo();
    s.count = 2;
    expect(h.canRedo).toBe(false);
    expect(h.currentIndex).toBe(1);
  });

  it("hides internal ents, idx, navSubs, and rec from Object.keys and JSON", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const keys = Object.keys(h);
    expect(keys).not.toContain("ents");
    expect(keys).not.toContain("idx");
    expect(keys).not.toContain("navSubs");
    expect(keys).not.toContain("rec");
    expect(keys).not.toContain("open");
    expect(keys).not.toContain("pre");
    expect(keys).not.toContain("sigs");
    expect(keys).not.toContain("setSig");
    const json = JSON.parse(JSON.stringify(h));
    expect(json).not.toHaveProperty("ents");
    expect(json).not.toHaveProperty("idx");
    expect(json).not.toHaveProperty("navSubs");
    expect(json).not.toHaveProperty("rec");
    expect(json).not.toHaveProperty("open");
    expect(json).not.toHaveProperty("pre");
    expect(json).not.toHaveProperty("sigs");
    expect(json).not.toHaveProperty("setSig");
  });

  it("notifies trackers in the same turn as a store mutation", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const seen: boolean[] = [];

    const stop = onUpdate(s, () => {
      seen.push(h.canUndo);
    });

    expect(seen).toEqual([false]);
    s.count = 1;
    expect(h.canUndo).toBe(true);
    expect(seen.at(-1)).toBe(true);
    stop();
  });

  it("notifies a canUndo-only onUpdate when history records", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const seen: Array<{ canUndo: boolean; canRedo: boolean; index: number }> =
      [];

    const stop = onUpdate(s, () => {
      seen.push({
        canUndo: h.canUndo,
        canRedo: h.canRedo,
        index: h.currentIndex,
      });
    });

    s.count = 1;
    s.count = 2;
    h.undo();
    h.redo();
    h.travelTo(0);
    h.clear();

    expect(seen[0]).toEqual({ canUndo: false, canRedo: false, index: 0 });
    expect(seen.some((row) => row.canUndo && row.index === 1)).toBe(true);
    expect(seen.some((row) => row.canUndo && row.index === 2)).toBe(true);
    expect(seen.some((row) => row.canRedo && row.index === 1)).toBe(true);
    expect(seen.at(-1)).toEqual({
      canUndo: false,
      canRedo: false,
      index: 0,
    });
    stop();
  });

  it("keeps computed() in sync with history navigation", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const canUndo = computed(() => h.canUndo);
    const historyIndex = computed(() => h.currentIndex);

    const seen: Array<{ canUndo: boolean; historyIndex: number }> = [];
    const stop = onUpdate(s, () => {
      seen.push({ canUndo: !!canUndo(), historyIndex: historyIndex() });
    });

    s.count = 1;
    expect(canUndo()).toBe(true);
    expect(historyIndex()).toBe(1);

    h.undo();
    expect(canUndo()).toBe(false);
    expect(historyIndex()).toBe(0);
    expect(h.canRedo).toBe(true);

    h.redo();
    expect(historyIndex()).toBe(1);

    h.clear();
    expect(canUndo()).toBe(false);
    expect(historyIndex()).toBe(0);
    expect(seen.at(-1)).toEqual({ canUndo: false, historyIndex: 0 });
    stop();
  });

  it("notifies computed-only onUpdate readers across undo, redo, travelTo, and clear", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const canUndo = computed(() => h.canUndo);
    const canRedo = computed(() => h.canRedo);
    const historyIndex = computed(() => h.currentIndex);
    const probe = store({ n: 0 });
    const seen: Array<{
      canUndo: boolean;
      canRedo: boolean;
      index: number;
    }> = [];

    const stop = onUpdate(probe, () => {
      seen.push({
        canUndo: !!canUndo(),
        canRedo: !!canRedo(),
        index: historyIndex(),
      });
    });

    expect(seen).toEqual([{ canUndo: false, canRedo: false, index: 0 }]);
    s.count = 1;
    s.count = 2;
    expect(seen.at(-1)).toEqual({
      canUndo: true,
      canRedo: false,
      index: 2,
    });

    h.undo();
    expect(seen.at(-1)).toEqual({
      canUndo: true,
      canRedo: true,
      index: 1,
    });

    h.redo();
    expect(seen.at(-1)).toEqual({
      canUndo: true,
      canRedo: false,
      index: 2,
    });

    h.travelTo(0);
    expect(seen.at(-1)).toEqual({
      canUndo: false,
      canRedo: true,
      index: 0,
    });

    h.clear();
    expect(seen.at(-1)).toEqual({
      canUndo: false,
      canRedo: false,
      index: 0,
    });
    stop();
  });

  it("lets a same-store subscriber read current history on every write", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const seen: Array<[number, number, boolean]> = [];
    const stop = s.subscribe(() => {
      seen.push([s.count, h.currentIndex, h.canUndo]);
    });

    expect(seen).toEqual([[0, 0, false]]);
    s.count = 1;
    s.count = 2;
    s.count = 3;
    expect(seen).toHaveLength(4);
    expect(seen).toEqual([
      [0, 0, false],
      [1, 1, true],
      [2, 2, true],
      [3, 3, true],
    ]);
    expect(
      seen.every(
        ([count, index, canUndo]) =>
          index === count && canUndo === count > 0
      )
    ).toBe(true);
    stop();
  });

  it("delivers fresh history once to a subscriber registered before history()", () => {
    const s = store({ count: 0 });
    const seen: Array<[number, number, boolean]> = [];
    let h: ReturnType<typeof history> | undefined;
    const stop = s.subscribe(() => {
      if (!h) return;
      seen.push([s.count, h.currentIndex, h.canUndo]);
    });
    h = history(s);

    s.count = 1;
    s.count = 2;
    s.count = 3;
    expect(seen).toHaveLength(3);
    expect(seen).toEqual([
      [1, 1, true],
      [2, 2, true],
      [3, 3, true],
    ]);
    expect(
      seen.every(
        ([count, index, canUndo]) =>
          index === count && canUndo === count > 0
      )
    ).toBe(true);
    stop();
  });

  it("delivers fresh history once for writes inside batch()", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const seen: Array<[number, number, boolean]> = [];
    const stop = s.subscribe(() => {
      seen.push([s.count, h.currentIndex, h.canUndo]);
    });

    expect(seen).toEqual([[0, 0, false]]);
    batch(s, () => {
      s.count = 1;
      s.count = 2;
      s.count = 3;
    });
    expect(seen).toHaveLength(2);
    expect(seen).toEqual([
      [0, 0, false],
      [3, 1, true],
    ]);
    expect(h.currentIndex).toBe(1);
    expect(h.getEntries().map((entry) => entry.state.count)).toEqual([0, 3]);
    stop();
  });

  it("keeps entries aligned with currentIndex inside same-store subscribers", () => {
    const s = store({ n: 0 });
    const h = history(s);
    const seen: Array<number | undefined> = [];
    const stop = s.subscribe(() => {
      seen.push(h.entries[h.currentIndex]?.state.n);
      expect(h.entries[h.currentIndex]).toBeDefined();
      expect(h.currentIndex).toBe(h.entries.length - 1);
    });

    s.n = 1;
    s.n = 2;
    expect(seen).toEqual([0, 1, 2]);
    stop();
  });

  it("keeps entries aligned with currentIndex inside batch()", () => {
    const s = store({ n: 0 });
    const h = history(s);
    const seen: Array<number | undefined> = [];
    const stop = s.subscribe(() => {
      seen.push(h.entries[h.currentIndex]?.state.n);
      expect(h.entries[h.currentIndex]).toBeDefined();
    });

    batch(s, () => {
      s.n = 1;
      s.n = 2;
      s.n = 3;
    });
    expect(seen).toEqual([0, 3]);
    expect(h.currentIndex).toBe(1);
    expect(h.entries[h.currentIndex].state.n).toBe(3);
    stop();
  });

  it("records the live write after undo() before same-store subscribers read entries", () => {
    const s = store({ n: 0 });
    const h = history(s);
    s.n = 1;
    s.n = 2;
    h.undo();
    expect(h.currentIndex).toBe(1);

    const seen: Array<{ index: number; n: number | undefined; redo: boolean }> =
      [];
    const stop = s.subscribe(() => {
      seen.push({
        index: h.currentIndex,
        n: h.entries[h.currentIndex]?.state.n,
        redo: h.canRedo,
      });
    });

    s.n = 99;
    expect(seen.at(-1)).toEqual({ index: 2, n: 99, redo: false });
    expect(h.entries.map((entry) => entry.state.n)).toEqual([0, 1, 99]);
    stop();
  });

  it("does not project currentIndex past maxEntries inside same-store subscribers", () => {
    const s = store({ n: 0 });
    const h = history(s, { maxEntries: 3 });
    const seen: number[] = [];
    const stop = s.subscribe(() => {
      seen.push(h.currentIndex);
      expect(h.currentIndex).toBeLessThan(3);
      expect(h.currentIndex).toBe(h.entries.length - 1);
      expect(h.entries[h.currentIndex]).toBeDefined();
    });

    s.n = 1;
    s.n = 2;
    s.n = 3;
    s.n = 4;
    expect(seen).toEqual([0, 1, 2, 2, 2]);
    expect(h.currentIndex).toBe(2);
    expect(h.entries).toHaveLength(3);
    stop();
  });

  it("lets a same-store subscriber read a fresh computed history index on the first write", () => {
    const s = store({ n: 0 });
    const h = history(s);
    const historyIndex = computed(() => h.currentIndex);
    const seen: Array<[number, number]> = [];
    const stop = s.subscribe(() => {
      seen.push([s.n, historyIndex()]);
    });

    expect(seen).toEqual([[0, 0]]);
    s.n = 1;
    s.n = 2;
    expect(seen).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
    stop();
  });

  it("records nested writes from key-tracked subscribers that read history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    let g = 0;
    const stop = s.subscribe(() => {
      void s.n;
      void h.currentIndex;
      if (s.n === 1 && !g++) s.n = 2;
    });

    s.n = 1;
    expect(s.n).toBe(2);
    expect(h.getEntries().map((entry) => entry.state.n)).toEqual([0, 2]);
    h.undo();
    expect(s.n).toBe(0);
    h.redo();
    expect(s.n).toBe(2);
    s.n = 3;
    expect(h.getEntries().map((entry) => entry.state.n)).toEqual([0, 2, 3]);
    stop();
  });

  it("records nested writes from global subscribers that read history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    let g = 0;
    const stop = s.subscribe(() => {
      void s.getState();
      void h.currentIndex;
      if (s.n === 1 && !g++) s.n = 2;
    });

    s.n = 1;
    expect(s.n).toBe(2);
    expect(h.getEntries().map((entry) => entry.state.n)).toEqual([0, 2]);
    stop();
  });

  it("records nested writes from snapshot-style subscribers that read history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    let g = 0;
    const stop = s.subscribe((cur) => {
      void h.currentIndex;
      if (cur.n === 1 && !g++) s.n = 2;
    });

    s.n = 1;
    expect(s.n).toBe(2);
    const recorded = h.getEntries().map((entry) => entry.state.n);
    expect(recorded.at(-1)).toBe(2);
    expect(recorded).toEqual([0, 1, 2]);
    stop();
  });

  it("records a nested write made after a mixed subscriber sees current history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    let g = 0;
    const stop = s.subscribe(() => {
      void s.n;
      if (h.currentIndex === 1 && s.n === 1 && !g++) s.n = 2;
    });

    s.n = 1;
    expect(s.n).toBe(2);
    expect(h.getEntries().map((entry) => entry.state.n).at(-1)).toBe(2);
    expect(h.currentIndex).toBe(h.getEntries().length - 1);
    stop();
  });

  it("does not notify on clear() when history already has one entry", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const probe = store({ n: 0 });
    let calls = 0;
    const stop = onUpdate(probe, () => {
      void h.canUndo;
      calls++;
    });

    expect(calls).toBe(1);
    h.clear();
    expect(calls).toBe(1);
    expect(h.entries.length).toBe(1);
    stop();
  });

  it("drops navigation subscribers when a tracker unsubscribes", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const probe = store({ n: 0 });
    const stop = onUpdate(probe, () => {
      void h.canUndo;
    });

    expect((h as any).navSubs.size).toBeGreaterThan(0);
    stop();
    expect((h as any).navSubs.size).toBe(0);
  });

  it("drops computed markDirty from navSubs after the last reader unsubscribes", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const canUndo = computed(() => h.canUndo);
    const probe = store({ n: 0 });
    const stop = onUpdate(probe, () => {
      void canUndo();
    });

    expect((h as any).navSubs.size).toBeGreaterThan(0);
    stop();
    s.count = 1;
    expect((h as any).navSubs.size).toBe(0);
  });

  it("destroy() stops recording and drops navigation subscribers", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const probe = store({ n: 0 });
    let calls = 0;
    const stop = onUpdate(probe, () => {
      void h.canUndo;
      calls++;
    });

    s.count = 1;
    const afterPush = calls;
    expect(afterPush).toBeGreaterThan(1);

    h.destroy();
    s.count = 2;
    expect(h.getEntries().length).toBe(2);
    expect(h.currentIndex).toBe(1);
    expect(h.canUndo).toBe(true);
    expect(calls).toBe(afterPush);

    h.undo();
    expect(s.count).toBe(0);
    expect(h.currentIndex).toBe(0);
    expect(calls).toBe(afterPush);
    stop();
  });
});

describe("JodsElement.render() history auto-track", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("repaints from canUndo, canRedo, and currentIndex with no timer", async () => {
    const s = store({ count: 0 });
    const h = history(s);
    let renders = 0;

    class HistoryBar extends JodsElement {
      render() {
        renders++;
        this.textContent = `${h.currentIndex}:${h.canUndo ? 1 : 0}${
          h.canRedo ? 1 : 0
        }`;
      }
    }

    define(uniqueName("hist-bar"), HistoryBar);
    const el = new HistoryBar();
    document.body.appendChild(el);

    expect(el.textContent).toBe("0:00");
    expect(renders).toBe(1);

    s.count = 1;
    await tick();
    expect(el.textContent).toBe("1:10");

    s.count = 2;
    await tick();
    expect(el.textContent).toBe("2:10");

    h.undo();
    await tick();
    expect(el.textContent).toBe("1:11");
    expect(s.count).toBe(1);

    h.redo();
    await tick();
    expect(el.textContent).toBe("2:10");

    h.travelTo(0);
    await tick();
    expect(el.textContent).toBe("0:01");

    h.travelTo(2);
    await tick();
    expect(el.textContent).toBe("2:10");

    h.clear();
    await tick();
    expect(el.textContent).toBe("0:00");
    expect(h.entries.length).toBe(1);
  });

  it("repaints computed-only readers across undo, redo, travelTo, and clear", async () => {
    const s = store({ count: 0 });
    const h = history(s);
    const canUndo = computed(() => h.canUndo);
    const canRedo = computed(() => h.canRedo);
    const historyIndex = computed(() => h.currentIndex);
    let renders = 0;

    class HistoryBar extends JodsElement {
      render() {
        renders++;
        this.textContent = `${historyIndex()}:${canUndo() ? 1 : 0}${
          canRedo() ? 1 : 0
        }`;
      }
    }

    define(uniqueName("hist-computed"), HistoryBar);
    const el = new HistoryBar();
    document.body.appendChild(el);

    expect(el.textContent).toBe("0:00");
    expect(renders).toBe(1);

    s.count = 1;
    await tick();
    expect(el.textContent).toBe("1:10");

    s.count = 2;
    await tick();
    expect(el.textContent).toBe("2:10");

    h.undo();
    await tick();
    expect(el.textContent).toBe("1:11");

    h.redo();
    await tick();
    expect(el.textContent).toBe("2:10");

    h.travelTo(0);
    await tick();
    expect(el.textContent).toBe("0:01");

    h.clear();
    await tick();
    expect(el.textContent).toBe("0:00");
    expect(h.entries.length).toBe(1);
  });

  it("stops auto-repaint after destroy() and element disconnect", async () => {
    const s = store({ count: 0 });
    const h = history(s);
    let renders = 0;

    class HistoryBar extends JodsElement {
      render() {
        renders++;
        this.textContent = `${h.canUndo}:${h.currentIndex}`;
      }
    }

    define(uniqueName("hist-destroy"), HistoryBar);
    const el = new HistoryBar();
    document.body.appendChild(el);
    expect(el.textContent).toBe("false:0");

    s.count = 1;
    await tick();
    expect(el.textContent).toBe("true:1");
    const afterPush = renders;

    h.destroy();
    s.count = 2;
    await tick();
    expect(renders).toBe(afterPush);
    expect(el.textContent).toBe("true:1");

    el.remove();
    h.undo();
    await tick();
    expect(renders).toBe(afterPush);
  });
});
