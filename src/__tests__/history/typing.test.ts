/** What someone types into a field is one undo step (#470). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, onUpdate, store, flush } from "../../index";
import { batch } from "../../batch";
import { history } from "../../history";
import { sync, type Link } from "../../live";
import { closeAll, device, open } from "../helpers/device";
import type { HistoryOptions } from "../../history";
type Item = { name: string; price: number; done: boolean };

function setup(options?: HistoryOptions) {
  const list = store({
    items: [
      { name: "Tent", price: 1, done: false },
      { name: "Soap", price: 2, done: false },
    ] as Item[],
    changed: 0,
  });
  return { list, h: history(list, options) };
}

/** "textarea" for a longer text. */
let tag = "input";
afterEach(() => void (tag = "input"));

/** An input event like the one for a key in a text field. Others have no `inputType`. */
function fire(change: () => void, event: Event = new InputEvent("input", { inputType: "insertText", bubbles: true })) {
  const input = document.createElement(tag);
  document.body.append(input);
  flush();
  input.addEventListener(event.type, change);
  input.dispatchEvent(event);
  flush();
  input.remove();
}

/** Lets the open turn close, so the next write can start a new step. */
const tick = () => Promise.resolve();

/** Types letter by letter behind what is there. */
async function type(item: Item, text: string) {
  for (const letter of text) {
    fire(() => (item.name += letter));
    await tick();
  }
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("typing and undo", () => {
  it("a typed word is one step, and redo brings all of it back", async () => {
    const { list, h } = setup();
    await type(list.items[0], "abc");
    expect(h.currentIndex + 1).toBe(2);
    h.undo();
    expect([list.items[0].name, h.canUndo, h.canRedo]).toEqual(["Tent", false, true]);
    h.redo();
    expect([list.items[0].name, h.canUndo, h.canRedo]).toEqual(["Tentabc", true, false]);
  });

  it("a form handler that also writes to another object does not split the word", async () => {
    const form = store({ values: { name: "" }, state: { dirty: false } }), h = history(form);
    for (const letter of "abc") {
      fire(() => {
        form.values.name += letter;
        form.state.dirty = true;
      });
      await tick();
    }
    flush();
    expect(h.currentIndex).toBe(1);
    h.undo();
    flush();
    expect(form).toMatchObject({ values: { name: "" }, state: { dirty: false } });
  });

  it("another field starts a new step", async () => {
    const { list, h } = setup();
    await type(list.items[0], "ab");
    await tick();
    await type(list.items[1], "cd");
    await tick();
    await type(list.items[0], "ef");
    const seen = [list.items.map((i) => i.name).join()];
    while (h.canUndo) {
      h.undo();
      seen.push(list.items.map((i) => i.name).join());
    }
    expect(seen).toEqual(["Tentabef,Soapcd", "Tentab,Soapcd", "Tentab,Soap", "Tent,Soap"]);
  });

  it("in a field of one line, all is one step until somebody leaves it", async () => {
    const { list, h } = setup();
    for (const letter of "abcd") {
      await type(list.items[0], letter);
      await tick();
      vi.advanceTimersByTime(60_000);
    }
    expect(h.currentIndex).toBe(1);
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    field.blur();
    field.remove();
    await type(list.items[0], "e");
    expect(h.currentIndex).toBe(2);
    h.undo();
    expect(list.items[0].name).toBe("Tentabcd");
    h.undo();
    expect(list.items[0].name).toBe("Tent");
  });

  it("in a longer text, a pause starts a new step, slow typing does not", async () => {
    tag = "textarea";
    const { list, h } = setup();
    for (const letter of "abcd") {
      await type(list.items[0], letter);
      await tick();
      vi.advanceTimersByTime(900);
    }
    expect(h.currentIndex + 1).toBe(2);
    vi.advanceTimersByTime(100);
    await type(list.items[0], "e");
    expect(h.currentIndex + 1).toBe(3);
  });

  it("anything else that is written ends the step", async () => {
    const { list, h } = setup();
    await type(list.items[0], "ab");
    await tick();
    // Another tab, sync, a button: no typing.
    list.items.push({ name: "Rope", price: 3, done: false });
    await tick();
    await type(list.items[0], "cd");
    expect(h.currentIndex + 1).toBe(4);
    h.undo();
    expect([list.items[0].name, list.items.length]).toEqual(["Tentab", 3]);
  });

  it("the same place written by something else is a step of its own", async () => {
    const { list, h } = setup();
    await type(list.items[0], "ab");
    await tick();
    list.items[0].name = "From another tab";
    await tick();
    await type(list.items[0], "c");
    expect(h.currentIndex + 1).toBe(4);
  });

  it.each(["undo and redo", "travelTo()", "flush()"])("%s ends the step", async (how) => {
    const { list, h } = setup();
    await type(list.items[0], "ab");
    if (how === "undo and redo") {
      h.undo();
      h.redo();
    } else if (how === "flush()") h.flush();
    else {
      h.travelTo(0);
      h.travelTo(1);
    }
    await type(list.items[0], "c");
    expect(list.items[0].name).toBe("Tentabc");
    h.undo();
    expect(list.items[0].name).toBe("Tentab");
    h.undo();
    expect(list.items[0].name).toBe("Tent");
  });

  it("clear() ends the step", async () => {
    const { list, h } = setup();
    await type(list.items[0], "ab");
    h.clear();
    await type(list.items[0], "c");
    expect(list.items[0].name).toBe("Tentabc");
    h.undo();
    expect(list.items[0].name).toBe("Tentab");
    expect(h.canUndo).toBe(false);
  });

  it("typing after an undo drops what could be redone", async () => {
    const { list, h } = setup();
    await type(list.items[0], "ab");
    h.undo();
    await type(list.items[0], "xy");
    expect(list.items[0].name).toBe("Tentxy");
    expect(h.canRedo).toBe(false);
  });

  it("every other change stays a step: clicks, lists to choose from, checkboxes, timers", async () => {
    const { list, h } = setup();
    const item = list.items[0];
    const click = () => new MouseEvent("click", { bubbles: true });
    const plain = () => new Event("input", { bubbles: true });
    for (const change of [
      () => fire(() => (item.name += "7"), click()),
      () => fire(() => (item.name += "8"), click()),
      () => fire(() => (item.name = "small"), plain()),
      () => fire(() => (item.name = "large"), plain()),
      () => fire(() => item.price++, click()),
      () => fire(() => item.price++, click()),
      () => (item.name += "x"),
      () => (item.name += "y"),
    ]) {
      const before = h.currentIndex + 1;
      change();
      await tick();
      expect(h.currentIndex + 1).toBe(before + 1);
    }
    // A write after the event, for example after a request, is not typing.
    const before = (h.currentIndex + 1);
    for (const letter of "ab") {
      fire(() => void Promise.resolve().then(() => (item.name += letter)));
      await Promise.resolve();
      await Promise.resolve();
      h.flush();
    }
    expect((h.currentIndex + 1)).toBe(before + 2);
  });

  it("numbers, and a handler that writes several places, are one step too", async () => {
    const { list, h } = setup();
    let text = "";
    for (const digit of "925") {
      fire(() => {
        list.items[0].price = Number((text += digit));
        list.changed++;
      });
      await tick();
    }
    expect(h.currentIndex + 1).toBe(2);
    expect(list).toMatchObject({ changed: 3, items: [{ price: 925 }, { price: 2 }] });
    h.undo();
    expect([list.items[0].price, list.changed]).toEqual([1, 0]);
  });

  it("a comma that makes a tag is one step, between the texts before and after it", async () => {
    const form = store({ text: "", tags: [] as string[] });
    const h = history(form);
    for (const letter of "ab,cd") {
      fire(() => {
        if (letter === ",") {
          form.tags.push(form.text);
          form.text = "";
        } else form.text += letter;
      });
      await tick();
    }
    const seen = () => `${form.text} [${form.tags}]`;
    const back = [seen()];
    while (h.canUndo) {
      h.undo();
      back.push(seen());
    }
    flush();
    expect(back).toEqual(["cd [ab]", " [ab]", "ab []", " []"]);
  });

  /** What Chrome sends for one key: the field has the old text in `beforeinput`, the new one in `input`. */
  function key(field: HTMLInputElement, value: string, inputType: string, isComposing = false) {
    const init = { inputType, isComposing, bubbles: true, composed: true };
    field.dispatchEvent(new InputEvent("beforeinput", init));
    flush();
    field.value = value;
    flush();
    field.dispatchEvent(new InputEvent("input", init));
    flush();
  }

  it.each([
    ["one key over a selected text", ["x", "xy"], "insertText"],
    ["cut", [""], "deleteByCut"],
    ["paste over it", ["a longer text than before"], "insertFromPaste"],
    ["delete all and type again", ["", "n", "ne"], "deleteContentBackward"],
    ["delete a word and type again", ["one ", "one s", "one si"], "deleteWordBackward"],
  ])("%s: undo brings back the text before it", async (_, values, inputType) => {
    const { list, h } = setup();
    const field = document.createElement("input");
    document.body.append(field);
    field.value = list.items[0].name = "";
    h.clear();
    field.addEventListener("input", () => (list.items[0].name = field.value));
    for (let n = 1; n <= 7; n++) {
      key(field, "one two".slice(0, n), "insertText");
      await tick();
    }
    key(field, "one tw", "deleteContentBackward"); // this begins a step, and the next letter belongs to it
    await tick();
    key(field, "one two", "insertText");
    await tick();
    for (const value of values) {
      key(field, value, value === values[0] ? inputType : "insertText");
      await tick();
    }
    flush();
    expect(list.items[0].name).toBe(values.at(-1));
    h.undo();
    flush();
    expect(list.items[0].name).toBe("one two");
    field.remove();
  });

  it("an IME that replaces its letters stays in the step, a click on bold is one of its own", async () => {
    const { list, h } = setup();
    const field = document.createElement("input");
    document.body.append(field);
    field.addEventListener("input", () => (list.items[0].name = field.value));
    for (const value of ["n", "ni", "nih", "\u4f60"]) {
      key(field, value, "insertCompositionText", true);
      await tick();
    }
    flush();
    expect(h.currentIndex + 1).toBe(2);
    key(field, "<b>\u4f60</b>", "formatBold");
    await tick();
    key(field, "\u4f60", "formatBold");
    await tick();
    expect(h.currentIndex + 1).toBe(4);
    field.remove();
  });

  it("the first letter can add the key", async () => {
    const form = store({ values: {} as Record<string, string> });
    const h = history(form);
    for (const text of ["a", "ab", "abc"]) {
      fire(() => (form.values.name = text));
      await tick();
    }
    for (const text of ["x", "xy"]) {
      fire(() => (form.values[12] = text)); // an id
      await tick();
    }
    flush();
    expect((h.currentIndex + 1)).toBe(3);
    h.undo();
    h.undo();
    flush();
    expect(form.values).toEqual({});
  });

  it("no step is left when the handler takes the letter back", async () => {
    const { list, h } = setup();
    const seen: boolean[] = [];
    const stop = onUpdate(list, () => void seen.push(h.canUndo));
    const canUndo = computed(() => h.canUndo);
    fire(() => {
      list.items[0].name = "Tent!";
      expect(canUndo()).toBe(true);
      list.items[0].name = "Tent";
    });
    expect([(h.currentIndex + 1), h.canUndo, canUndo(), seen.at(-1)]).toEqual([1, false, false, false]);
    await type(list.items[0], "bc");
    expect(list.items[0].name).toBe("Tentbc");
    h.undo();
    expect(list.items[0].name).toBe("Tent");
    stop();
  });

  // The field was empty, or had a text and then a pause
  it.each(["", "old "])("a comma that clears the field before it adds the tag keeps the text (%j)", async (start) => {
    const form = store({ text: start, tags: [] as string[] });
    const h = history(form);
    for (const letter of "ab,cd") {
      fire(() => {
        if (letter === ",") {
          const tag = form.text;
          form.text = "";
          form.tags.push(tag);
        } else form.text += letter;
      });
      await tick();
    }
    const seen = [`${form.text}|${form.tags}`];
    while (h.canUndo) {
      h.undo();
      seen.push(`${form.text}|${form.tags}`);
    }
    flush();
    expect(seen).toEqual([`cd|${start}ab`, `|${start}ab`, `${start}ab|`, `${start}|`]);
  });

  describe("in a field of one line", () => {
    /** A real field, which has the text. IME: with an input method, as on most phones. */
    async function press(item: Item, next: string, inputType: string, data: string | null, isComposing = false) {
      const field = document.body.appendChild(document.createElement("input"));
      field.value = item.name;
      const init = { inputType, data, isComposing, bubbles: true };
      field.dispatchEvent(new InputEvent("beforeinput", init));
      field.value = next;
      field.addEventListener("input", () => (item.name = field.value));
      field.dispatchEvent(new InputEvent("input", init));
      flush();
      field.remove();
      await tick();
    }
    const type = async (item: Item, text: string) => {
      for (const letter of text) await press(item, item.name + letter, "insertText", letter);
    };
    const back = async (item: Item, n = 1) => {
      while (n--) await press(item, item.name.slice(0, -1), "deleteContentBackward", null);
    };
    it("a text that was deleted letter by letter comes back, also when another one was typed", async () => {
      const { list, h } = setup(), item = list.items[1];
      list.items[1].name = "";
      flush();
      await type(item, "Call");
      await back(item, 4);
      expect(item.name).toBe("");
      h.undo();
      expect(item.name).toBe("Call");
      h.redo();
      expect(item.name).toBe("");
      await type(item, "Milk");
      const all = h.currentIndex;
      await back(item, 4);
      await type(item, "Tea");
      expect(h.currentIndex).toBe(all + 1);
      h.undo();
      expect(item.name).toBe("Milk");
    });
    it("a wrong first letter, or a few at the end, make no step", async () => {
      const { list, h } = setup(), item = list.items[1];
      list.items[1].name = "";
      flush();
      await type(item, "x");
      await back(item);
      await type(item, "Callk");
      await back(item, 2);
      h.undo();
      expect([item.name, h.currentIndex]).toEqual(["", 1]);
      h.redo();
      expect(item.name).toBe("Cal");
    });
    it("something else that is written while letters go is a step of its own", async () => {
      const { list, h } = setup(), item = list.items[0];
      await type(item, "xyz");
      await back(item, 2);
      list.items[1].done = true;
      flush();
      expect(h.currentIndex).toBe(2);
      h.undo();
      expect([item.name, list.items[1].done]).toEqual(["Tentx", false]);
      h.undo();
      expect([item.name, h.canUndo]).toEqual(["Tent", false]);
    });
    it("with an input method, a text that was selected comes back, and the words stay one step", async () => {
      const { list, h } = setup(), item = list.items[0];
      const word = async (from: string, ...texts: string[]) => {
        document.body.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
        for (const text of texts) await press(item, from + text, "insertCompositionText", text, true);
      };
      await word("Tent ", "b", "bi", "big");
      await word("Tent big ", "r", "red");
      expect([item.name, h.currentIndex]).toEqual(["Tent big red", 1]);
      await word("", "R", "Ro", "Rope");
      expect([item.name, h.currentIndex]).toEqual(["Rope", 2]);
      h.undo();
      expect(item.name).toBe("Tent big red");
      h.undo();
      expect(item.name).toBe("Tent");
    });
    it("Enter ends the step", async () => {
      const { list, h } = setup(), item = list.items[0];
      await type(item, "1");
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      await type(item, "2");
      h.undo();
      expect(item.name).toBe("Tent1");
    });
  });

  it("a typing mistake that is corrected makes no step in a field of one line", async () => {
    const { list, h } = setup();
    const item = list.items[0];
    await type(item, "xyz");
    fire(() => (item.name = item.name.slice(0, -1)), new InputEvent("input", { inputType: "deleteContentBackward", bubbles: true }));
    await tick();
    await type(item, "a");
    expect([item.name, h.currentIndex]).toEqual(["Tentxya", 1]);
    h.undo();
    expect([item.name, h.canUndo]).toEqual(["Tent", false]);
  });

  it("in a longer text, deleting letters begins a new step, as with Ctrl+Z in a plain field", async () => {
    tag = "textarea";
    const { list, h } = setup();
    const item = list.items[0];
    await type(item, " xyz");
    for (let i = 0; i < 2; i++) {
      fire(
        () => (item.name = item.name.slice(0, -1)),
        new InputEvent("input", { inputType: "deleteContentBackward", bubbles: true })
      );
      await tick();
    }
    await type(item, "a");
    expect(item.name).toBe("Tent xa");
    h.undo();
    expect(item.name).toBe("Tent xyz");
    h.undo();
    expect([item.name, h.canUndo]).toEqual(["Tent", false]);
  });

  it("in a longer text, holding Backspace until it is empty leaves the text to undo", async () => {
    tag = "textarea";
    const form = store({ text: "" });
    const h = history(form);
    const back = () =>
      fire(
        () => (form.text = form.text.slice(0, -1)),
        new InputEvent("input", { inputType: "deleteContentBackward", bubbles: true })
      );
    for (const letter of "abc") {
      fire(() => (form.text += letter));
      await tick();
    }
    for (let i = 0; i < 3; i++) {
      back();
      await tick();
    }
    flush();
    expect(form.text).toBe("");
    // What is typed after the deleting belongs to it, also when a letter is corrected
    for (const letter of "xy") {
      fire(() => (form.text += letter));
      await tick();
    }
    back();
    await tick();
    fire(() => (form.text += "z"));
    await tick();
    expect(form.text).toBe("xz");
    h.undo();
    flush();
    expect(form.text).toBe("abc");
    h.redo();
    flush();
    expect(form.text).toBe("xz");
  });

  it("batch() in the handler, and a write by a subscriber, stay in the step", async () => {
    const { list, h } = setup();
    const stop = onUpdate(list, () => {
      list.changed = list.items[0].name.length;
    });
    list.changed = 4;
    h.clear();
    for (const letter of "abc") {
      fire(() => batch(() => {
        list.items[0].name += letter;
        list.items[0].price++;
      }));
      await tick();
    }
    flush();
    expect(list.changed).toBe(7);
    h.undo();
    flush();
    expect(list.items[0]).toMatchObject({ name: "Tent", price: 1 });
    expect(h.canUndo).toBe(false);
    stop();
  });

  it("somebody else types into the same field in between: undo() goes back to what they wrote, and not before it", async () => {
    const { list, h } = setup(), x = new EventTarget() as EventTarget & Link, y = new EventTarget() as EventTarget & Link;
    x.postMessage = (data) => y.dispatchEvent(new MessageEvent("message", { data }));
    y.postMessage = (data) => x.dispatchEvent(new MessageEvent("message", { data }));
    const other = store(JSON.parse(JSON.stringify(list))), stops = [sync(list, x), sync(other, y)];
    await type(list.items[0], "ab");
    await tick();
    vi.advanceTimersByTime(200);
    other.items[0].name += "!"; // the same field
    other.changed = 5;
    flush();
    expect([list.items[0].name, list.changed]).toEqual(["Tentab!", 5]);
    await tick();
    await type(list.items[0], "cd");
    const seen = [[list.items[0].name, list.changed]];
    while (h.canUndo) {
      h.undo();
      seen.push([list.items[0].name, list.changed]);
    }
    flush();
    expect(seen).toEqual([["Tentab!cd", 5], ["Tentab!", 5]]);
    expect(other.items[0].name).toBe("Tentab!");
    h.redo();
    flush();
    expect([list.items[0].name, other.items[0].name]).toEqual(["Tentab!cd", "Tentab!cd"]);
    stops.forEach((stop) => stop());
  });

  it("what somebody else changes elsewhere does not end the step", async () => {
    const d = device(), start = () => ({ items: [{ id: 1, name: "Tent" }], changed: 0 });
    const { s: list, hear } = open(d, start()), other = open(d, start()), h = history(list);
    await type(list.items[0], "ab");
    await tick();
    other.s.changed = 5;
    flush();
    hear();
    await type(list.items[0], "cd");
    expect([list.items[0].name, list.changed]).toEqual(["Tentabcd", 5]);
    h.undo();
    expect([list.items[0].name, list.changed, h.canUndo]).toEqual(["Tent", 5, false]);
    h.destroy();
    closeAll();
  });

  it("maxEntries counts steps, not letters", async () => {
    const { list, h } = setup({ maxEntries: 3 });
    list.items[0].done = true;
    await type(list.items[0], "abcdefgh");
    expect((h.currentIndex + 1)).toBe(3);
    h.undo();
    h.undo();
    expect(list.items[0]).toMatchObject({ name: "Tent", done: false });
  });

  it("works in a shadow root", async () => {
    const { list, h } = setup();
    const host = document.createElement("div");
    document.body.append(host);
    const input = document.createElement("input");
    host.attachShadow({ mode: "open" }).append(input);
    input.addEventListener("input", () => (list.items[0].name += "a"));
    for (let i = 0; i < 3; i++) {
      input.dispatchEvent(new InputEvent("input", { inputType: "insertText", bubbles: true, composed: true }));
      await tick();
    }
    flush();
    expect((h.currentIndex + 1)).toBe(2);
    host.remove();
  });

  it("throttleMs works as before", async () => {
    const { list, h } = setup({ throttleMs: 300 });
    await type(list.items[0], "ab");
    await tick();
    vi.advanceTimersByTime(300);
    await type(list.items[0], "cd");
    await tick();
    vi.advanceTimersByTime(300);
    expect(list.items[0].name).toBe("Tentabcd");
    h.undo();
    expect(list.items[0].name).toBe("Tentab");
    h.undo();
    expect(list.items[0].name).toBe("Tent");
  });
});
