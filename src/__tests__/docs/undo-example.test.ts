import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { store, flush } from "../../index";

it("the undo example in the docs works as written", async () => {
  vi.useFakeTimers();
  const page = readFileSync("docs/docs/time-travel-debugging.md", "utf8");
  const code = /```js\n((?:(?!```)[\s\S])*?NoteEditor\.define[\s\S]*?)```/.exec(page)![1];
  new Function("store", "JodsElement", "history", "html", code.replace(/^import .*$/gm, ""))(
    store, JodsElement, history, html
  );
  const el = document.createElement("note-editor");
  document.body.append(el);
  const text = el.querySelector("textarea")!;
  const [undo, redo] = Array.from(el.querySelectorAll("button"));
  flush();
  expect([undo.disabled, redo.disabled]).toEqual([true, true]);
  for (const value of ["h", "he", "hello"]) {
    text.value = value;
    text.dispatchEvent(new InputEvent("input", { inputType: "insertText" }));
  }
  text.dispatchEvent(new Event("blur"));
  await vi.advanceTimersByTimeAsync(0);
  expect(undo.disabled).toBe(false);
  undo.click();
  await vi.advanceTimersByTimeAsync(0);
  expect([text.value, undo.disabled, redo.disabled]).toEqual(["", true, false]);
  redo.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(text.value).toBe("hello");
  vi.useRealTimers();
});
