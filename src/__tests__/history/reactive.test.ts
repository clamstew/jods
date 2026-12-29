/**
 * Reactive history navigation state (#114).
 * Reading canUndo / canRedo / currentIndex tracks history updates.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { store, computed, onUpdate, flush, json as jodsJson } from "../../index";
import { history } from "../../history";
import { batch } from "../../batch";
import { JodsElement, define } from "../../element";
import { follow } from "../helpers/follow";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

describe("jods/history reactive navigation", () => {
  it("exposes canUndo, canRedo, and currentIndex", () => {
    const s = store({ count: 0 });
    const h = history(s);

    flush();
    expect(h.currentIndex).toBe(0);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect("entries" in h).toBe(false);
    expect("getEntries" in h).toBe(false);
    expect("getCurrentIndex" in h).toBe(false);

    s.count = 1;
    flush();
    expect(h.currentIndex).toBe(1);
    expect(h.canUndo).toBe(true);
    expect(h.canRedo).toBe(false);

    h.undo();
    flush();
    expect(h.currentIndex).toBe(0);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(true);

    h.redo();
    flush();
    expect(h.canRedo).toBe(false);

    h.undo();
    s.count = 2;
    flush();
    expect(h.canRedo).toBe(false);
    expect(h.currentIndex).toBe(1);
  });

  it("hides its own fields from Object.keys and JSON", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const keys = Object.keys(h);
    // Only what is public: `store`, `maxEntries` and so on were there in 4.x too.
    const json = JSON.parse(JSON.stringify(h));
    // Internals stay hidden. 6.0: `moved` is a pulse cell; seen/index/before/after are gone.
    for (const name of ["undo", "redo", "travelTo", "flush", "clear", "destroy"]) {
      expect(keys).not.toContain(name);
      expect(json).not.toHaveProperty(name);
    }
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
    flush();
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
    h.flush();
    s.count = 2;
    h.undo();
    h.redo();
    h.travelTo(0);
    h.clear();

    flush();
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
    flush();
    expect(canUndo()).toBe(true);
    expect(historyIndex()).toBe(1);

    h.undo();
    flush();
    expect(canUndo()).toBe(false);
    expect(historyIndex()).toBe(0);
    expect(h.canRedo).toBe(true);

    h.redo();
    flush();
    expect(historyIndex()).toBe(1);

    h.clear();
    flush();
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
    h.flush();
    s.count = 2;
    flush();
    expect(seen.at(-1)).toEqual({
      canUndo: true,
      canRedo: false,
      index: 2,
    });

    h.undo();
    flush();
    expect(seen.at(-1)).toEqual({
      canUndo: true,
      canRedo: true,
      index: 1,
    });

    h.redo();
    flush();
    expect(seen.at(-1)).toEqual({
      canUndo: true,
      canRedo: false,
      index: 2,
    });

    h.travelTo(0);
    flush();
    expect(seen.at(-1)).toEqual({
      canUndo: false,
      canRedo: true,
      index: 0,
    });

    h.clear();
    flush();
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
    const stop = onUpdate(s, () => {
      seen.push([s.count, h.currentIndex, h.canUndo]);
    });

    expect(seen).toEqual([[0, 0, false]]);
    s.count = 1;
    h.flush();
    s.count = 2;
    h.flush();
    s.count = 3;
    flush();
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
    const stop = onUpdate(s, () => {
      if (!h) return;
      seen.push([s.count, h.currentIndex, h.canUndo]);
    });
    h = history(s);

    s.count = 1;
    h.flush();
    s.count = 2;
    h.flush();
    s.count = 3;
    flush();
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
    const stop = onUpdate(s, () => {
      seen.push([s.count, h.currentIndex, h.canUndo]);
    });

    expect(seen).toEqual([[0, 0, false]]);
    batch(s, () => {
      s.count = 1;
      s.count = 2;
      s.count = 3;
    });
    flush();
    expect(seen).toHaveLength(2);
    expect(seen).toEqual([
      [0, 0, false],
      [3, 1, true],
    ]);
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(s.count).toBe(0);
    stop();
  });

  it("does not double-fire onUpdate or subscribe for one write inside batch()", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const fromUpdate: Array<[number, boolean]> = [];
    const fromSubscribe: Array<[number, boolean]> = [];
    const stopUpdate = onUpdate(s, () => {
      fromUpdate.push([s.count, h.canUndo]);
    });
    const stopSubscribe = onUpdate(s, () => {
      fromSubscribe.push([s.count, h.canUndo]);
    });

    batch(s, () => {
      s.count = 1;
    });
    flush();
    expect(fromUpdate.filter((row) => row[0] === 1)).toEqual([[1, true]]);
    expect(fromSubscribe.filter((row) => row[0] === 1)).toEqual([[1, true]]);
    stopUpdate();
    stopSubscribe();
  });

  it("lets same-store subscribers read currentIndex on every write", () => {
    const s = store({ n: 0 });
    const h = history(s);
    const seen: number[] = [];
    const stop = onUpdate(s, () => {
      seen.push(h.currentIndex);
    });

    s.n = 1;
    h.flush();
    s.n = 2;
    flush();
    expect(seen).toEqual([0, 1, 2]);
    stop();
  });

  it("lets same-store subscribers read currentIndex inside batch()", () => {
    const s = store({ n: 0 });
    const h = history(s);
    const seen: number[] = [];
    const stop = onUpdate(s, () => {
      seen.push(h.currentIndex);
    });

    batch(s, () => {
      s.n = 1;
      s.n = 2;
      s.n = 3;
    });
    flush();
    expect(seen).toEqual([0, 1]);
    expect(h.currentIndex).toBe(1);
    expect(s.n).toBe(3);
    stop();
  });

  it("records the live write after undo() before same-store subscribers read history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    s.n = 1;
    h.flush();
    s.n = 2;
    h.undo();
    flush();
    expect(h.currentIndex).toBe(1);

    const seen: Array<{ index: number; n: number; redo: boolean }> = [];
    const stop = onUpdate(s, () => {
      seen.push({
        index: h.currentIndex,
        n: s.n,
        redo: h.canRedo,
      });
    });

    s.n = 99;
    flush();
    expect(seen.at(-1)).toEqual({ index: 2, n: 99, redo: false });
    h.undo();
    flush();
    expect(s.n).toBe(1);
    stop();
  });

  it("does not project currentIndex past maxEntries inside same-store subscribers", () => {
    const s = store({ n: 0 });
    const h = history(s, { maxEntries: 3 });
    const seen: number[] = [];
    const stop = onUpdate(s, () => {
      seen.push(h.currentIndex);
      flush();
      expect(h.currentIndex).toBeLessThanOrEqual(3);
    });

    s.n = 1;
    h.flush();
    s.n = 2;
    h.flush();
    s.n = 3;
    h.flush();
    s.n = 4;
    flush();
    expect(seen.at(-1)).toBe(3);
    expect(h.currentIndex).toBe(3);
    stop();
  });

  it("lets a same-store subscriber read a fresh computed history index on the first write", () => {
    const s = store({ n: 0 });
    const h = history(s);
    const historyIndex = computed(() => h.currentIndex);
    const seen: Array<[number, number]> = [];
    const stop = onUpdate(s, () => {
      seen.push([s.n, historyIndex()]);
    });

    expect(seen).toEqual([[0, 0]]);
    s.n = 1;
    h.flush();
    expect(seen.at(-1)).toEqual([1, 1]);
    s.n = 2;
    flush();
    expect(seen.at(-1)).toEqual([2, 2]);
    stop();
  });

  it("records nested writes from key-tracked subscribers that read history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    let g = 0;
    const stop = onUpdate(s, () => {
      void s.n;
      void h.currentIndex;
      if (s.n === 1 && !g++) s.n = 2;
    });

    s.n = 1;
    flush();
    expect(s.n).toBe(2);
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(s.n).toBe(0);
    h.redo();
    flush();
    expect(s.n).toBe(2);
    h.flush();
    s.n = 3;
    flush();
    expect(h.currentIndex).toBe(2);
    stop();
  });

  it("records nested writes from global subscribers that read history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    let g = 0;
    const stop = onUpdate(s, () => {
      void jodsJson(s);
      void h.currentIndex;
      if (s.n === 1 && !g++) s.n = 2;
    });

    s.n = 1;
    flush();
    expect(s.n).toBe(2);
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(s.n).toBe(0);
    stop();
  });

  it("records nested writes from snapshot-style subscribers that read history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    let g = 0;
    const stop = follow(s, (cur) => {
      void h.currentIndex;
      if (cur.n === 1 && !g++) s.n = 2;
    });

    s.n = 1;
    flush();
    expect(s.n).toBe(2);
    expect(s.n).toBe(2);
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(s.n).toBe(0);
    stop();
  });

  it("does not re-enter a whole-store subscriber that writes twice", () => {
    const s = store({ step: 0 });
    const h = history(s);
    let depth = 0;
    let maxDepth = 0;
    let runs = 0;
    const stop = onUpdate(s, () => {
      depth++;
      maxDepth = Math.max(maxDepth, depth);
      runs++;
      void jodsJson(s);
      void h.currentIndex;
      if (s.step === 1) s.step = 2;
      depth--;
    });

    s.step = 1;
    flush();
    expect(maxDepth).toBe(1);
    expect(s.step).toBe(2);
    expect(runs).toBeGreaterThan(1);
    stop();
  });

  it("does not evaluate unread root computed or getters on write", () => {
    let lazyEvals = 0;
    let boomEvals = 0;
    let getterReads = 0;
    const s = store({
      count: 0,
      lazy: computed(() => {
        lazyEvals++;
        return 1;
      }),
      boom: computed(() => {
        boomEvals++;
        throw new Error("unread computed");
      }),
      get hidden() {
        getterReads++;
        throw new Error("unread getter");
      },
    });
    const h = history(s);

    flush();
    expect(lazyEvals).toBe(0);
    expect(boomEvals).toBe(0);
    expect(getterReads).toBe(0);

    expect(() => {
      s.count = 1;
    }).not.toThrow();
    expect(lazyEvals).toBe(0);
    expect(boomEvals).toBe(0);
    expect(getterReads).toBe(0);
    expect(h.currentIndex).toBe(1);

    s.count = 2;
    flush();
    expect(lazyEvals).toBe(0);
    expect(boomEvals).toBe(0);
    expect(getterReads).toBe(0);
  });

  it("lets a snapshot-style subscriber hear clear()", () => {
    const s = store({ n: 0 });
    const h = history(s);
    const seen: number[] = [];
    const stop = follow(s, () => {
      seen.push(h.currentIndex);
    });

    s.n = 1;
    h.flush();
    s.n = 2;
    h.clear();
    flush();
    expect(seen.at(-1)).toBe(0);
    expect(h.currentIndex).toBe(0);
    stop();
  });

  it("records a nested write made after a mixed subscriber sees current history", () => {
    const s = store({ n: 0 });
    const h = history(s);
    let g = 0;
    const stop = onUpdate(s, () => {
      void s.n;
      if (h.currentIndex === 1 && s.n === 1 && !g++) s.n = 2;
    });

    s.n = 1;
    flush();
    expect(s.n).toBe(2);
    expect(s.n).toBe(2);
    expect(h.currentIndex).toBe(1);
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
    flush();
    expect(calls).toBe(1);
    expect(h.canUndo).toBe(false);
    stop();
  });

  it("lets go of a reader of canUndo that stopped", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const probe = store({ n: 0 });
    let runs = 0;
    const stop = onUpdate(probe, () => {
      runs++;
      void h.canUndo;
    });

    s.count = 1;
    flush();
    expect(runs).toBe(2);
    stop();
    h.undo();
    s.count = 2;
    flush();
    expect(runs).toBe(2);
  });

  it("a computed value over canUndo does not run after its last reader stopped", () => {
    const s = store({ count: 0 });
    const h = history(s);
    let runs = 0;
    const canUndo = computed(() => (runs++, h.canUndo));
    const probe = store({ n: 0 });
    const stop = onUpdate(probe, () => {
      void canUndo();
    });

    stop();
    runs = 0;
    s.count = 1;
    h.undo();
    flush();
    expect(runs).toBe(0);
    h.redo();
    flush();
    expect(canUndo()).toBe(true);
  });

  it("does not re-evaluate computed canUndo while that answer stays the same", () => {
    const s = store({ count: 0 });
    const h = history(s);
    let undoEvals = 0;
    let redoEvals = 0;
    let indexEvals = 0;
    const canUndo = computed(() => (undoEvals++, h.canUndo));
    const canRedo = computed(() => (redoEvals++, h.canRedo));
    const historyIndex = computed(() => (indexEvals++, h.currentIndex));
    const view = computed(() => ({ undo: h.canUndo }));
    const seen: boolean[] = [];
    const stop = onUpdate(s, () => {
      seen.push(!!canUndo());
      void canRedo();
      void view();
    });

    s.count = 1;
    flush();
    expect(historyIndex()).toBe(1);
    const undoAfter1 = undoEvals;
    const redoAfter1 = redoEvals;
    const indexAfter1 = indexEvals;
    const seenAfter1 = seen.length;
    h.flush();
    s.count = 2;
    h.flush();
    s.count = 3;
    flush();
    expect(canUndo()).toBe(true);
    expect(canRedo()).toBe(false);
    expect(historyIndex()).toBe(3);
    expect(undoEvals).toBe(undoAfter1);
    expect(redoEvals).toBe(redoAfter1);
    expect(indexEvals).toBeGreaterThan(indexAfter1);
    expect(seen).toHaveLength(seenAfter1);
    stop();
  });

  it("keeps a write from a canUndo reader in the open undo step", () => {
    const s = store({ count: 0, extra: 0 });
    const h = history(s);
    const stop = onUpdate(s, () => {
      if (h.canUndo && s.extra === 0) s.extra = 1;
    });

    s.count = 1;
    flush();
    expect(s.extra).toBe(1);
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect({ count: s.count, extra: s.extra }).toEqual({ count: 0, extra: 0 });
    stop();
  });

  it("destroy() stops recording; undo() still works, and is heard", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const probe = store({ n: 0 });
    let calls = 0;
    const stop = onUpdate(probe, () => {
      void h.canUndo;
      flush();
      calls++;
      flush();
    });

    s.count = 1;
    flush();
    const afterPush = calls;
    expect(afterPush).toBeGreaterThan(1);

    h.destroy();
    flush();
    s.count = 2;
    flush();
    expect(h.currentIndex).toBe(1);
    expect(h.canUndo).toBe(true);
    expect(calls).toBe(afterPush);

    h.undo();
    flush();
    expect(s.count).toBe(0);
    expect(h.currentIndex).toBe(0);
    expect(calls).toBe(afterPush + 1); // canUndo is different now. In 4.7 it did not hear of that
    stop();
    flush();
  });
});

describe("JodsElement.render() history auto-track", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    flush();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    flush();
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

    flush();
    expect(el.textContent).toBe("0:00");
    expect(renders).toBe(1);

    s.count = 1;
    await tick();
    expect(el.textContent).toBe("1:10");

    h.flush();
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
    expect(h.canUndo).toBe(false);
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

    flush();
    expect(el.textContent).toBe("0:00");
    expect(renders).toBe(1);

    s.count = 1;
    await tick();
    expect(el.textContent).toBe("1:10");

    h.flush();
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
    expect(h.canUndo).toBe(false);
  });

  it("does not repaint a computed canUndo object while canUndo stays true", async () => {
    const s = store({ count: 0 });
    const h = history(s);
    const view = computed(() => ({ undo: h.canUndo }));
    let renders = 0;

    class HistoryView extends JodsElement {
      render() {
        renders++;
        this.textContent = view().undo ? "undo" : "none";
      }
    }

    define(uniqueName("hist-view"), HistoryView);
    const el = new HistoryView();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("none");

    s.count = 1;
    await tick();
    expect(el.textContent).toBe("undo");
    const afterUndo = renders;

    h.flush();
    s.count = 2;
    s.count = 3;
    await tick();
    expect(el.textContent).toBe("undo");
    expect(renders).toBe(afterUndo);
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
    flush();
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

  it("tells who reads currentIndex about clear(), at the start and at the end", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const seen: number[] = [];
    onUpdate(store({}), () => seen.push(h.currentIndex));
    s.count = 1;
    h.flush();
    s.count = 2;
    h.clear();
    s.count = 3;
    h.undo();
    h.clear();
    flush();
    expect(h.canUndo).toBe(false);
    expect(seen.at(-1)).toBe(0);
  });

  it("one click stays one step when a subscriber that reads canUndo writes too", () => {
    const s = store({ count: 0, extra: 0 });
    const h = history(s);
    onUpdate(s, () => {
      if (h.canUndo && s.extra < 3) s.extra++;
    });
    s.count = 1;
    flush();
    expect(s.extra).toBe(2);
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect({ count: s.count, extra: s.extra }).toEqual({ count: 0, extra: 0 });
  });

  it("the same when it writes further inside, or follows a row", () => {
    const s = store({ rows: [{ done: false }], o: { extra: 0 } });
    const h = history(s);
    onUpdate(s, () => {
      if (h.canUndo && s.o.extra < 3) s.o.extra++;
    });
    s.rows[0].done = true;
    flush();
    expect([s.o.extra, h.currentIndex]).toEqual([2, 1]);
    h.undo();
    flush();
    expect([s.rows[0].done, s.o.extra]).toEqual([false, 0]);
  });

  it("tells about the last write when a subscriber calls destroy() on it", () => {
    const s = store({ count: 0 });
    onUpdate(s, () => {
      if (s.count === 2) h.destroy();
    });
    const h = history(s);
    let seen: unknown;
    onUpdate(store({}), () => (seen = [h.canUndo, h.currentIndex]));
    s.count = 1;
    h.flush();
    s.count = 2;
    flush();
    expect(seen).toEqual([true, 2]);
    s.count = 3;
    flush();
    expect(seen).toEqual([true, 2]);
  });
});
