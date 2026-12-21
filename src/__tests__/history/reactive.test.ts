/**
 * Reactive history navigation state (#114).
 * Reading canBack / canForward / currentIndex tracks history updates.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { store, computed, onUpdate } from "../../index";
import { history } from "../../history";
import { JodsElement, define } from "../../element";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

describe("jods/history reactive navigation", () => {
  it("exposes canBack, canForward, currentIndex, and aliases", () => {
    const s = store({ count: 0 });
    const h = history(s);

    expect(h.currentIndex).toBe(0);
    expect(h.index).toBe(0);
    expect(h.canBack).toBe(false);
    expect(h.canUndo).toBe(false);
    expect(h.canForward).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.entries).toBe(h.getEntries());
    expect(h.getCurrentIndex()).toBe(h.currentIndex);

    s.count = 1;
    expect(h.currentIndex).toBe(1);
    expect(h.canBack).toBe(true);
    expect(h.canForward).toBe(false);

    h.back();
    expect(h.currentIndex).toBe(0);
    expect(h.canBack).toBe(false);
    expect(h.canForward).toBe(true);
    expect(h.canRedo).toBe(true);

    h.forward();
    expect(h.canForward).toBe(false);

    h.back();
    s.count = 2;
    expect(h.canForward).toBe(false);
    expect(h.currentIndex).toBe(1);
  });

  it("notifies trackers in the same turn as a store mutation", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const seen: boolean[] = [];

    const stop = onUpdate(s, () => {
      seen.push(h.canBack);
    });

    expect(seen).toEqual([false]);
    s.count = 1;
    expect(h.canBack).toBe(true);
    expect(seen.at(-1)).toBe(true);
    stop();
  });

  it("notifies a canBack-only onUpdate when history records", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const seen: Array<{ canBack: boolean; canForward: boolean; index: number }> =
      [];

    const stop = onUpdate(s, () => {
      seen.push({
        canBack: h.canBack,
        canForward: h.canForward,
        index: h.currentIndex,
      });
    });

    s.count = 1;
    s.count = 2;
    h.back();
    h.forward();
    h.travelTo(0);
    h.clear();

    expect(seen[0]).toEqual({ canBack: false, canForward: false, index: 0 });
    expect(seen.some((row) => row.canBack && row.index === 1)).toBe(true);
    expect(seen.some((row) => row.canBack && row.index === 2)).toBe(true);
    expect(seen.some((row) => row.canForward && row.index === 1)).toBe(true);
    expect(seen.at(-1)).toEqual({
      canBack: false,
      canForward: false,
      index: 0,
    });
    stop();
  });

  it("keeps computed() in sync with history navigation", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const canUndo = computed(() => h.canBack);
    const historyIndex = computed(() => h.currentIndex);

    const seen: Array<{ canUndo: boolean; historyIndex: number }> = [];
    const stop = onUpdate(s, () => {
      seen.push({ canUndo: !!canUndo(), historyIndex: historyIndex() });
    });

    s.count = 1;
    expect(canUndo()).toBe(true);
    expect(historyIndex()).toBe(1);

    h.back();
    expect(canUndo()).toBe(false);
    expect(historyIndex()).toBe(0);
    expect(h.canForward).toBe(true);

    h.forward();
    expect(historyIndex()).toBe(1);

    h.clear();
    expect(canUndo()).toBe(false);
    expect(historyIndex()).toBe(0);
    expect(seen.at(-1)).toEqual({ canUndo: false, historyIndex: 0 });
    stop();
  });

  it("destroy() stops recording and drops navigation subscribers", () => {
    const s = store({ count: 0 });
    const h = history(s);
    const probe = store({ n: 0 });
    let calls = 0;
    const stop = onUpdate(probe, () => {
      void h.canBack;
      calls++;
    });

    s.count = 1;
    const afterPush = calls;
    expect(afterPush).toBeGreaterThan(1);

    h.destroy();
    s.count = 2;
    expect(h.getEntries().length).toBe(2);
    expect(h.currentIndex).toBe(1);
    expect(h.canBack).toBe(true);
    expect(calls).toBe(afterPush);

    h.back();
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

  it("repaints from canBack, canForward, and currentIndex with no timer", async () => {
    const s = store({ count: 0 });
    const h = history(s);
    let renders = 0;

    class HistoryBar extends JodsElement {
      render() {
        renders++;
        this.textContent = `${h.currentIndex}:${h.canBack ? 1 : 0}${
          h.canForward ? 1 : 0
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

    h.back();
    await tick();
    expect(el.textContent).toBe("1:11");
    expect(s.count).toBe(1);

    h.forward();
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

  it("stops auto-repaint after destroy() and element disconnect", async () => {
    const s = store({ count: 0 });
    const h = history(s);
    let renders = 0;

    class HistoryBar extends JodsElement {
      render() {
        renders++;
        this.textContent = `${h.canBack}:${h.currentIndex}`;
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
    h.back();
    await tick();
    expect(renders).toBe(afterPush);
  });
});
