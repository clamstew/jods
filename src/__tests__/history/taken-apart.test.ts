/** The methods work without their history in front: `const { undo } = h` and `@click=${h.undo}`. */
import { describe, expect, it, vi } from "vitest";
import { store } from "../../index";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { History, history } from "../../history";

const setup = () => {
  const counter = store({ count: 0 });
  const counterHistory = history(counter);
  counter.count = 1;
  counter.count = 2;
  return { counter, counterHistory };
};

describe("history methods taken apart", () => {
  it("work after destructuring", () => {
    const { counter, counterHistory } = setup();
    const { undo, redo, back, forward, travelTo, clear, destroy, getEntries, getCurrentIndex } = counterHistory;
    const steps: Array<[() => void, number]> = [[undo, 1], [redo, 2], [back, 1], [forward, 2], [() => travelTo(0), 0]];
    for (const [step, count] of steps) {
      step();
      expect([counter.count, getCurrentIndex()]).toEqual([count, count]);
    }
    clear();
    expect(getEntries().length).toBe(1);
    destroy();
    counter.count = 9;
    expect(getEntries().length).toBe(1);
  });

  it("flush() ends the open throttleMs step", () => {
    const note = store({ text: "" });
    const noteHistory = history(note, { throttleMs: 1000 });
    const { flush, destroy } = noteHistory;
    note.text = "a";
    flush();
    expect(noteHistory.entries.length).toBe(2);
    destroy();
  });

  it("belong to their own history", () => {
    const a = setup();
    const b = setup();
    const { undo } = a.counterHistory;
    undo.call(b.counterHistory);
    expect([a.counter.count, b.counter.count]).toEqual([1, 2]);
  });

  it("work as handlers in a template, and ignore the event", () => {
    const { counter, counterHistory } = setup();
    class HistoryHandlers extends JodsElement {
      render() {
        return html`<button @click=${counterHistory.undo}>Undo</button><button @click=${counterHistory.redo}>Redo</button>`;
      }
    }
    customElements.define("history-handlers", HistoryHandlers);
    const el = document.createElement("history-handlers");
    document.body.append(el);
    const [undo, redo] = Array.from(el.querySelectorAll("button"));
    undo.click();
    expect(counter.count).toBe(1);
    undo.click();
    expect(counter.count).toBe(0);
    redo.click();
    expect(counter.count).toBe(1);
    el.remove();
  });

  it("a subclass and an app can still replace them", () => {
    class LoggedHistory extends History<{ count: number }> {
      log: string[] = [];
      undo() {
        this.log.push("undo");
        super.undo();
      }
      travelTo(index: number) {
        this.log?.push(`to ${index}`);
        super.travelTo(index);
      }
      redo = () => void this.log.push("own redo");
    }
    const counter = store({ count: 0 });
    const counterHistory = new LoggedHistory(counter);
    counter.count = 1;
    const { undo, redo } = counterHistory;
    undo();
    redo();
    expect(counterHistory.log).toEqual(["undo", "to 0", "own redo"]);
    expect(counter.count).toBe(0);

    const mine = vi.fn();
    counterHistory.undo = mine;
    counterHistory.undo();
    expect(mine).toHaveBeenCalledTimes(1);
  });

  it("do not show up in Object.keys(), for...in or JSON", () => {
    const { counterHistory } = setup();
    const names = ["undo", "redo", "back", "forward", "travelTo", "flush", "clear", "destroy", "getEntries", "getCurrentIndex"];
    const shown: string[] = [];
    for (const key in counterHistory) shown.push(key);
    for (const name of names) {
      expect(Object.keys(counterHistory)).not.toContain(name);
      expect(shown).not.toContain(name);
      expect(JSON.parse(JSON.stringify(counterHistory))).not.toHaveProperty(name);
    }
  });
});
