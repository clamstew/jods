/**
 * back(), forward(), canBack and canForward are the names from before 4.6.
 * They work until 5.0. Remove this file with them.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, onUpdate, store } from "../../index";
import { JodsElement } from "../../element";
import { History, history } from "../../history";
import { createTestHistory } from "../../history/test-adapter";

const setup = () => {
  const counter = store({ count: 0 });
  const counterHistory = history(counter);
  counter.count = 1;
  counter.count = 2;
  return { counter, counterHistory };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the old names in jods/history", () => {
  it("do the same as the new ones, and can be mixed with them", () => {
    const { counter, counterHistory } = setup();
    const can = () => {
      const { canUndo, canRedo, canBack, canForward } = counterHistory;
      expect([canBack, canForward]).toEqual([canUndo, canRedo]);
      return [counter.count, canUndo, canRedo];
    };
    expect(can()).toEqual([2, true, false]);
    counterHistory.back();
    expect(can()).toEqual([1, true, true]);
    counterHistory.undo();
    expect(can()).toEqual([0, false, true]);
    counterHistory.back(); // nothing left
    counterHistory.undo();
    expect(can()).toEqual([0, false, true]);
    counterHistory.forward();
    expect(can()).toEqual([1, true, true]);
    counterHistory.redo();
    counterHistory.redo();
    counterHistory.forward();
    expect(can()).toEqual([2, true, false]);
  });

  it("record the open throttleMs step first", () => {
    for (const name of ["undo", "back"] as const) {
      const note = store({ text: "" });
      const noteHistory = history(note, { throttleMs: 1000 });
      note.text = "a";
      noteHistory[name]();
      expect([note.text, noteHistory.entries.length]).toEqual(["", 2]);
      noteHistory.destroy();
    }
  });

  it("are reactive in computed(), onUpdate() and render()", async () => {
    const { counter, counterHistory } = setup();
    const old = computed(() => `${counterHistory.canBack},${counterHistory.canForward}`);
    const seen: string[] = [];
    const stop = onUpdate(counter, () => {
      seen.push(old());
    });
    class OldNames extends JodsElement {
      render() {
        this.textContent = `${counterHistory.canBack},${counterHistory.canForward}`;
      }
    }
    customElements.define("old-names", OldNames);
    const el = document.createElement("old-names");
    document.body.append(el);
    expect([old(), el.textContent]).toEqual(["true,false", "true,false"]);

    counterHistory.travelTo(0);
    expect([old(), seen.at(-1)]).toEqual(["false,true", "false,true"]);
    counterHistory.redo();
    expect([old(), seen.at(-1)]).toEqual(["true,true", "true,true"]);
    counterHistory.undo();
    await vi.waitFor(() => expect(el.textContent).toBe("false,true"));
    stop();
    el.remove();
  });

  it("take one step when an app replaced or spied on one of them", () => {
    const { counter, counterHistory } = setup();
    const back = vi.spyOn(counterHistory, "back");
    counterHistory.back();
    expect([back.mock.calls.length, counter.count]).toEqual([1, 1]);
    counterHistory.undo();
    expect([back.mock.calls.length, counter.count]).toEqual([1, 0]);
  });

  it("do not loop with an app's own undo() that calls back(), or the other way round", () => {
    const { counter, counterHistory } = setup();
    counterHistory.undo = () => counterHistory.back();
    counterHistory.redo = () => counterHistory.forward();
    counterHistory.undo();
    expect(counter.count).toBe(1);
    counterHistory.redo();
    expect(counter.count).toBe(2);

    const other = setup();
    other.counterHistory.back = () => other.counterHistory.undo();
    other.counterHistory.back();
    expect(other.counter.count).toBe(1);

    class UndoHistory extends History<{ count: number }> {
      undo() {
        this.back();
      }
      get canUndo() {
        return this.canBack;
      }
    }
    const last = store({ count: 0 });
    const lastHistory = new UndoHistory(last);
    last.count = 1;
    last.count = 2;
    lastHistory.undo();
    expect([last.count, lastHistory.canUndo]).toEqual([1, true]);
  });

  it("still go through an overridden travelTo(), and only for a step that exists", () => {
    const { counterHistory } = setup();
    const travelTo = vi.spyOn(counterHistory, "travelTo");
    counterHistory.forward();
    counterHistory.redo();
    counterHistory.back();
    counterHistory.undo();
    counterHistory.undo();
    expect(travelTo.mock.calls).toEqual([[1], [0]]);
  });

  it("work on the history of the test adapter", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const counter = store({ count: 0 });
    const counterHistory = createTestHistory(counter);
    counter.count = 1;
    counter.count = 2;
    counterHistory.back();
    expect(counter.count).toBe(1);
    counterHistory.undo();
    expect(counter.count).toBe(0);
  });

  it("do not warn", () => {
    const warn = vi.spyOn(console, "warn");
    const { counterHistory } = setup();
    counterHistory.back();
    counterHistory.forward();
    void counterHistory.canBack;
    expect(warn).not.toHaveBeenCalled();
  });
});
