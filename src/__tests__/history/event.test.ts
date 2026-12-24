/** Everything that one click or key press writes is one undo step (#474). */
import { afterEach, describe, expect, it } from "vitest";
import { computed, onUpdate, store } from "../../index";
import { batch } from "../../batch";
import { history } from "../../history";
import type { HistoryOptions } from "../../history";

function setup(options?: HistoryOptions) {
  const list = store({ items: ["a", "b", "c"], changed: 0 });
  return { list, h: history(list, options), text: () => list.items.join("") };
}
type List = ReturnType<typeof setup>["list"];

const move = (list: List, from: number, to: number) => {
  const [item] = list.items.splice(from, 1);
  list.items.splice(to, 0, item);
};

/** Runs `handler` in an event on a new element. */
function on(name: string, handler: (event: Event) => void, event = new Event(name, { bubbles: true })) {
  const el = document.body.appendChild(document.createElement("button"));
  el.addEventListener(name, handler);
  el.dispatchEvent(event);
}
const click = (handler: (event: Event) => void) => on("click", handler);

afterEach(() => {
  document.body.innerHTML = "";
});

describe("one event is one undo step", () => {
  it.each(["click", "change", "keydown", "submit", "drop", "pointerup"])("moving a row in %s", (name) => {
    const { list, h, text } = setup();
    on(name, () => move(list, 0, 2));
    expect([text(), h.entries.length]).toEqual(["bca", 2]);
    expect(h.entries[1].diff).toBeDefined();
    h.undo();
    expect([text(), h.canUndo, h.canRedo]).toEqual(["abc", false, true]);
    h.redo();
    expect(text()).toBe("bca");
  });

  it("two clicks are two steps, also with the same event object", () => {
    const { list, h } = setup();
    const event = new Event("click");
    for (let i = 0; i < 2; i++) on("click", () => move(list, 0, 2), event);
    expect(h.entries.length).toBe(3);
  });

  it("code without an event stays as it is", () => {
    const { list, h } = setup();
    move(list, 0, 2);
    expect(h.entries.length).toBe(3);
    click(() => list.changed++);
    move(list, 0, 2);
    expect(h.entries.length).toBe(6);
  });

  it("canUndo, computed values and subscribers are right during the event", () => {
    const { list, h } = setup();
    const canUndo = computed(() => h.canUndo);
    const seen: string[] = [];
    const stop = onUpdate(list, () => void seen.push(`${list.items.length} ${h.canUndo} ${h.currentIndex}`));
    seen.length = 0;
    click(() => {
      const [item] = list.items.splice(0, 1);
      expect([h.canUndo, canUndo(), h.canRedo]).toEqual([true, true, false]);
      list.items.push(item);
      expect([h.canUndo, canUndo(), h.entries.length]).toEqual([true, true, 2]);
      expect(h.entries[1].state.items).toEqual(["b", "c", "a"]);
    });
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.every((line) => line.endsWith("true 1"))).toBe(true);
    stop();
  });

  it("what a subscriber writes belongs to the step", () => {
    const { list, h } = setup();
    const stop = onUpdate(list, () => {
      list.changed = list.items.length;
    });
    h.clear();
    click(() => {
      list.items.pop();
      list.items.pop();
    });
    expect([list.changed, h.entries.length]).toEqual([1, 2]);
    stop();
  });

  it("two stores have a step each", () => {
    const a = setup();
    const b = setup();
    click(() => {
      a.list.items.pop();
      b.list.items.pop();
      a.list.changed++;
      b.list.changed++;
    });
    expect([a.h.entries.length, b.h.entries.length]).toEqual([2, 2]);
    a.h.undo();
    expect([a.text(), a.list.changed, b.text()]).toEqual(["abc", 0, "ab"]);
  });

  it("batch() inside, and writes around it", () => {
    const { list, h, text } = setup();
    click(() => {
      list.changed++;
      batch(list, () => move(list, 0, 2));
      list.changed++;
    });
    expect(h.entries.length).toBe(2);
    h.undo();
    expect([text(), list.changed]).toEqual(["abc", 0]);
  });

  it("undo in a handler takes one step back, and a write after it is a new one", () => {
    const { list, h, text } = setup();
    click(() => move(list, 0, 2));
    click(() => list.items.pop());
    on("keydown", () => h.undo());
    expect([text(), h.canRedo]).toEqual(["bca", true]);
    on("keydown", () => {
      h.undo();
      list.changed = 7;
      list.items.pop();
    });
    expect([text(), list.changed, h.entries.length, h.canRedo]).toEqual(["ab", 7, 2, false]);
    h.undo();
    expect([text(), list.changed]).toEqual(["abc", 0]);
  });

  it("undo in the handler that wrote takes all of it back", () => {
    const { list, h, text } = setup();
    click(() => {
      move(list, 0, 2);
      h.undo();
    });
    expect([text(), h.canUndo, h.canRedo]).toEqual(["abc", false, true]);
  });

  it("flush() in a handler ends the step", () => {
    const { list, h } = setup();
    click(() => {
      list.changed = 1;
      h.flush();
      list.changed = 2;
      list.items.pop();
    });
    expect(h.entries.map((e) => e.state.changed)).toEqual([0, 1, 2]);
  });

  it("an event inside of an event belongs to the outer one", () => {
    const { list, h, text } = setup();
    const inner = document.body.appendChild(document.createElement("button"));
    inner.addEventListener("click", () => move(list, 0, 2));
    click(() => {
      list.changed++;
      inner.click();
      inner.dispatchEvent(new CustomEvent("saved"));
      list.changed++;
    });
    expect(h.entries.length).toBe(2);
    h.undo();
    expect([text(), list.changed]).toEqual(["abc", 0]);
  });

  it("what comes after await is a new step", async () => {
    const { list, h } = setup();
    let done!: () => void;
    const saved = new Promise<void>((resolve) => (done = resolve));
    click(async () => {
      list.changed = 1;
      list.items.pop();
      await saved;
      list.changed = 2;
    });
    done();
    await saved;
    expect(h.entries.map((e) => e.state.changed)).toEqual([0, 1, 2]);
  });

  it("no step is left when the click changed nothing in the end", () => {
    const { list, h } = setup();
    click(() => {
      list.changed = 1;
      list.changed = 0;
    });
    expect([h.entries.length, h.canUndo]).toEqual([1, false]);
  });

  it("typing after a click is a step of its own, also in the same place", () => {
    const form = store({ text: "old", tags: [] as string[] });
    const h = history(form);
    const key = (run: () => void) =>
      on("input", run, new InputEvent("input", { inputType: "insertText", bubbles: true }));
    click(() => (form.text = ""));
    for (const letter of "ab") key(() => (form.text += letter));
    expect(h.entries.map((e) => e.state.text)).toEqual(["old", "", "ab"]);
    // The comma, with the writes in the other order.
    key(() => {
      const { text } = form;
      form.text = "";
      form.tags.push(text);
    });
    expect(h.entries.length).toBe(4);
    h.undo();
    expect(form).toMatchObject({ text: "ab", tags: [] });
  });

  it("throttleMs works as before", () => {
    const { list, h } = setup({ throttleMs: 300 });
    click(() => move(list, 0, 2));
    expect(h.entries.length).toBe(1);
    h.flush();
    expect(h.entries.length).toBe(2);
  });
});
