/** What someone types into a field is one undo step (#470). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, onUpdate, store } from "../../index";
import { batch } from "../../batch";
import { history } from "../../history";
import { sync } from "../../sync";
import { persist } from "../../persist/local";
import type { HistoryOptions } from "../../history";
import { diff } from "../../diff";

const changed = (steps: { state: any }[], i: number): any => diff(steps[i - 1].state, steps[i].state);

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

/** An input event like the one for a key in a text field. Others have no `inputType`. */
function fire(change: () => void, event: Event = new InputEvent("input", { inputType: "insertText", bubbles: true })) {
  const input = document.createElement("input");
  document.body.append(input);
  input.addEventListener(event.type, change);
  input.dispatchEvent(event);
  input.remove();
}

/** Types letter by letter behind what is there. */
function type(item: Item, text: string) {
  for (const letter of text) fire(() => (item.name += letter));
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("typing and undo", () => {
  it("a typed word is one step, and redo brings all of it back", () => {
    const { list, h } = setup();
    type(list.items[0], "abc");
    expect(h.entries.length).toBe(2);
    expect(changed(h.entries, 1)).toEqual({ items: { 0: { name: { __old: "Tent", __new: "Tentabc" } } } });
    h.undo();
    expect([list.items[0].name, h.canUndo, h.canRedo]).toEqual(["Tent", false, true]);
    h.redo();
    expect([list.items[0].name, h.canUndo, h.canRedo]).toEqual(["Tentabc", true, false]);
  });

  it("another field starts a new step", () => {
    const { list, h } = setup();
    type(list.items[0], "ab");
    type(list.items[1], "cd");
    type(list.items[0], "ef");
    expect(h.entries.map((e) => e.state.items.map((i) => i.name).join())).toEqual([
      "Tent,Soap", "Tentab,Soap", "Tentab,Soapcd", "Tentabef,Soapcd",
    ]);
  });

  it("a pause starts a new step, slow typing does not", () => {
    const { list, h } = setup();
    for (const letter of "abcd") {
      type(list.items[0], letter);
      vi.advanceTimersByTime(900);
    }
    expect(h.entries.length).toBe(2);
    vi.advanceTimersByTime(100);
    type(list.items[0], "e");
    expect(h.entries.length).toBe(3);
  });

  it("anything else that is written ends the step", () => {
    const { list, h } = setup();
    type(list.items[0], "ab");
    // Another tab, sync, a button: no typing.
    list.items.push({ name: "Rope", price: 3, done: false });
    type(list.items[0], "cd");
    expect(h.entries.length).toBe(4);
    h.undo();
    expect([list.items[0].name, list.items.length]).toEqual(["Tentab", 3]);
  });

  it("the same place written by something else is a step of its own", () => {
    const { list, h } = setup();
    type(list.items[0], "ab");
    list.items[0].name = "From another tab";
    type(list.items[0], "c");
    expect(h.entries.length).toBe(4);
  });

  it.each(["undo and redo", "travelTo()", "flush()"])("%s ends the step", (how) => {
    const { list, h } = setup();
    type(list.items[0], "ab");
    if (how === "undo and redo") {
      h.undo();
      h.redo();
    } else if (how === "flush()") h.flush();
    else {
      h.travelTo(0);
      h.travelTo(1);
    }
    type(list.items[0], "c");
    expect(h.entries.map((e) => e.state.items[0].name)).toEqual(["Tent", "Tentab", "Tentabc"]);
  });

  it("clear() ends the step", () => {
    const { list, h } = setup();
    type(list.items[0], "ab");
    h.clear();
    type(list.items[0], "c");
    expect(h.entries.map((e) => e.state.items[0].name)).toEqual(["Tentab", "Tentabc"]);
  });

  it("typing after an undo drops what could be redone", () => {
    const { list, h } = setup();
    type(list.items[0], "ab");
    h.undo();
    type(list.items[0], "xy");
    expect(h.entries.map((e) => e.state.items[0].name)).toEqual(["Tent", "Tentxy"]);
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
      const before = h.entries.length;
      change();
      expect(h.entries.length).toBe(before + 1);
    }
    // A write after the event, for example after a request, is not typing.
    const before = h.entries.length;
    for (const letter of "ab")
      fire(() => void Promise.resolve().then(() => (item.name += letter)));
    await Promise.resolve();
    await Promise.resolve();
    expect(h.entries.length).toBe(before + 2);
  });

  it("numbers, and a handler that writes several places, are one step too", () => {
    const { list, h } = setup();
    let text = "";
    for (const digit of "925")
      fire(() => {
        list.items[0].price = Number((text += digit));
        list.changed++;
      });
    expect(h.entries.length).toBe(2);
    expect(h.entries[1].state).toMatchObject({ changed: 3, items: [{ price: 925 }, { price: 2 }] });
    h.undo();
    expect([list.items[0].price, list.changed]).toEqual([1, 0]);
  });

  it("a comma that makes a tag is one step, between the texts before and after it", () => {
    const form = store({ text: "", tags: [] as string[] });
    const h = history(form);
    for (const letter of "ab,cd")
      fire(() => {
        if (letter === ",") {
          form.tags.push(form.text);
          form.text = "";
        } else form.text += letter;
      });
    const seen = () => `${form.text} [${form.tags}]`;
    const back = [seen()];
    while (h.canUndo) {
      h.undo();
      back.push(seen());
    }
    expect(back).toEqual(["cd [ab]", " [ab]", "ab []", " []"]);
  });

  /** What Chrome sends for one key: the field has the old text in `beforeinput`, the new one in `input`. */
  function key(field: HTMLInputElement, value: string, inputType: string, isComposing = false) {
    const init = { inputType, isComposing, bubbles: true, composed: true };
    field.dispatchEvent(new InputEvent("beforeinput", init));
    field.value = value;
    field.dispatchEvent(new InputEvent("input", init));
  }

  it.each([
    ["one key over a selected text", ["x", "xy"], "insertText"],
    ["cut", [""], "deleteByCut"],
    ["paste over it", ["a longer text than before"], "insertFromPaste"],
    ["delete all and type again", ["", "n", "ne"], "deleteContentBackward"],
    ["delete a word and type again", ["one ", "one s", "one si"], "deleteWordBackward"],
  ])("%s: undo brings back the text before it", (_, values, inputType) => {
    const { list, h } = setup();
    const field = document.createElement("input");
    document.body.append(field);
    field.value = list.items[0].name = "";
    h.clear();
    field.addEventListener("input", () => (list.items[0].name = field.value));
    for (let n = 1; n <= 7; n++) key(field, "one two".slice(0, n), "insertText");
    key(field, "one tw", "deleteContentBackward"); // one letter belongs to the step
    key(field, "one two", "insertText");
    for (const value of values) key(field, value, value === values[0] ? inputType : "insertText");
    expect(h.entries.map((e) => e.state.items[0].name)).toEqual(["", "one two", values.at(-1)]);
    h.undo();
    expect(list.items[0].name).toBe("one two");
    field.remove();
  });

  it("an IME that replaces its letters stays in the step, a click on bold is one of its own", () => {
    const { list, h } = setup();
    const field = document.createElement("input");
    document.body.append(field);
    field.addEventListener("input", () => (list.items[0].name = field.value));
    for (const value of ["n", "ni", "nih", "\u4f60"]) key(field, value, "insertCompositionText", true);
    expect(h.entries.length).toBe(2);
    key(field, "<b>\u4f60</b>", "formatBold");
    key(field, "\u4f60", "formatBold");
    expect(h.entries.length).toBe(4);
    field.remove();
  });

  it("the first letter can add the key", () => {
    const form = store({ values: {} as Record<string, string> });
    const h = history(form);
    for (const text of ["a", "ab", "abc"]) fire(() => (form.values.name = text));
    for (const text of ["x", "xy"]) fire(() => (form.values[12] = text)); // an id
    expect(h.entries.length).toBe(3);
    h.undo();
    h.undo();
    expect(form.values).toEqual({});
  });

  it("no step is left when the handler takes the letter back", () => {
    const { list, h } = setup();
    const seen: boolean[] = [];
    const stop = onUpdate(list, () => void seen.push(h.canUndo));
    const canUndo = computed(() => h.canUndo);
    fire(() => {
      list.items[0].name = "Tent!";
      expect(canUndo()).toBe(true);
      list.items[0].name = "Tent";
    });
    expect([h.entries.length, h.canUndo, canUndo(), seen.at(-1)]).toEqual([1, false, false, false]);
    type(list.items[0], "bc");
    expect(h.entries.map((e) => e.state.items[0].name)).toEqual(["Tent", "Tentbc"]);
    stop();
  });

  // The field was empty, or had a text and then a pause
  it.each(["", "old "])("a comma that clears the field before it adds the tag keeps the text (%j)", (start) => {
    const form = store({ text: start, tags: [] as string[] });
    const h = history(form);
    for (const letter of "ab,cd")
      fire(() => {
        if (letter === ",") {
          const tag = form.text;
          form.text = "";
          form.tags.push(tag);
        } else form.text += letter;
      });
    const seen = [`${form.text}|${form.tags}`];
    while (h.canUndo) {
      h.undo();
      seen.push(`${form.text}|${form.tags}`);
    }
    expect(seen).toEqual([`cd|${start}ab`, `|${start}ab`, `${start}ab|`, `${start}|`]);
  });

  it("holding Backspace until the field is empty leaves the text to undo", () => {
    const form = store({ text: "" });
    const h = history(form);
    const back = () =>
      fire(
        () => (form.text = form.text.slice(0, -1)),
        new InputEvent("input", { inputType: "deleteContentBackward", bubbles: true })
      );
    for (const letter of "abc") fire(() => (form.text += letter));
    for (let i = 0; i < 3; i++) back();
    expect(h.entries.map((e) => e.state.text)).toEqual(["", "abc", ""]);
    // A letter that is corrected stays in the word
    for (const letter of "xy") fire(() => (form.text += letter));
    back();
    fire(() => (form.text += "z"));
    expect(h.entries.map((e) => e.state.text)).toEqual(["", "abc", "xz"]);
  });

  it("batch() in the handler, and a write by a subscriber, stay in the step", () => {
    const { list, h } = setup();
    const stop = onUpdate(list, () => {
      list.changed = list.items[0].name.length;
    });
    list.changed = 4;
    h.clear();
    for (const letter of "abc")
      fire(() => batch(list, () => {
        list.items[0].name += letter;
        list.items[0].price++;
      }));
    expect(list.changed).toBe(7);
    h.undo();
    expect(list.items[0]).toMatchObject({ name: "Tent", price: 1 });
    expect(h.canUndo).toBe(false);
    stop();
  });

  it("what another tab saved ends the step, and its own step is not mixed with the text", () => {
    localStorage.clear();
    const { list, h } = setup();
    const stop = persist(list, "typing");
    type(list.items[0], "ab");
    vi.advanceTimersByTime(200);
    const saved = JSON.parse(localStorage.getItem("typing")!);
    saved.items[0].name += "!"; // the same field
    localStorage.setItem("typing", JSON.stringify(saved));
    window.dispatchEvent(new StorageEvent("storage", { key: "typing" }));
    expect(list.items[0].name).toBe("Tentab!");
    type(list.items[0], "cd");
    expect(h.entries.map((e) => e.state.items[0].name)).toEqual([
      "Tent", "Tentab", "Tentab!", "Tentab!cd",
    ]);
    stop();
  });

  it("what sync brings in ends the step", async () => {
    const { list, h } = setup();
    const on: Record<string, (e: any) => void> = {};
    const sent: string[] = [];
    const wire = (out: (data: string) => void): any => ({
      readyState: 1, send: out, close() {}, removeEventListener() {},
      addEventListener: (name: string, run: any) => (on[name] = run),
    });
    const other = store({ items: [{ name: "Tent", price: 1, done: false }, { name: "Soap", price: 2, done: false }], changed: 0 });
    const stops = [
      sync(wire((data) => sent.push(data)), other, { autoReconnect: false }),
      sync(wire(() => {}), list, { autoReconnect: false }), // `on` is this one
    ];
    other.changed = 5;
    await vi.advanceTimersByTimeAsync(500);
    type(list.items[0], "ab");
    for (const data of sent) on.message({ data });
    expect(list.changed).toBe(5);
    type(list.items[0], "cd");
    expect(h.entries.map((e) => [e.state.items[0].name, e.state.changed])).toEqual([
      ["Tent", 0], ["Tentab", 0], ["Tentab", 5], ["Tentabcd", 5],
    ]);
    stops.forEach((stop) => stop());
  });

  it("maxEntries counts steps, not letters", () => {
    const { list, h } = setup({ maxEntries: 3 });
    list.items[0].done = true;
    type(list.items[0], "abcdefgh");
    expect(h.entries.length).toBe(3);
    h.undo();
    h.undo();
    expect(list.items[0]).toMatchObject({ name: "Tent", done: false });
  });

  it("works in a shadow root", () => {
    const { list, h } = setup();
    const host = document.createElement("div");
    document.body.append(host);
    const input = document.createElement("input");
    host.attachShadow({ mode: "open" }).append(input);
    input.addEventListener("input", () => (list.items[0].name += "a"));
    for (let i = 0; i < 3; i++)
      input.dispatchEvent(new InputEvent("input", { inputType: "insertText", bubbles: true, composed: true }));
    expect(h.entries.length).toBe(2);
    host.remove();
  });

  it("throttleMs works as before", () => {
    const { list, h } = setup({ throttleMs: 300 });
    type(list.items[0], "ab");
    vi.advanceTimersByTime(300);
    type(list.items[0], "cd");
    vi.advanceTimersByTime(300);
    expect(h.entries.map((e) => e.state.items[0].name)).toEqual(["Tent", "Tentab", "Tentabcd"]);
  });
});
