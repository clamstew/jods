import type { Page } from "@playwright/test";
import { expect, openShell, test } from "./helpers";

/** A field with an Undo and a Redo button. Its handler also writes to a second object, as forms do. */
async function openForm(page: Page) {
  await openShell(page);
  await page.evaluate(async () => {
    const { store } = await import("jods");
    const { JodsElement } = await import("jods/element");
    const { history } = await import("jods/history");
    const { html } = await import("jods/html");
    const form = store({ name: "", state: { dirty: false } });
    const past = history(form);
    const typed = (event: Event) => {
      form.name = (event.target as HTMLInputElement).value;
      form.state.dirty = true;
    };
    class UndoForm extends JodsElement {
      render() {
        return html`
          <input .value=${form.name} @input=${typed} />
          <button id="undo" ?disabled=${!past.canUndo} @click=${past.undo}>Undo</button>
          <button id="redo" ?disabled=${!past.canRedo} @click=${past.redo}>Redo</button>
          <output>${past.currentIndex} / ${past.length}</output>
        `;
      }
    }
    customElements.define("undo-form", UndoForm);
    document.getElementById("root")!.append(document.createElement("undo-form"));
  });
  await page.locator("undo-form input").focus();
}

/** Clicks a button until it is disabled, and tells what the field showed each time. */
async function clickAll(page: Page, button: "#undo" | "#redo") {
  const field = page.locator("undo-form input");
  const seen = [await field.inputValue()];
  while (seen.length < 20 && (await page.locator(button).isEnabled())) {
    await page.locator(button).click();
    seen.push(await field.inputValue());
  }
  return seen;
}

/** What someone does with the keyboard, and what the field shows before the first Undo and after each one. */
const cases: [string, (page: Page) => Promise<void>, string[]][] = [
  ["a word is one step", (page) => page.keyboard.type("hello"), ["hello", ""]],
  [
    "a pause of a second begins a new step",
    async (page) => {
      await page.keyboard.type("one ");
      await page.waitForTimeout(1100);
      await page.keyboard.type("two");
    },
    ["one two", "one ", ""],
  ],
  [
    "deleting begins a new step, as with Ctrl+Z in a plain field",
    async (page) => {
      await page.keyboard.type("helo");
      await page.keyboard.press("Backspace");
      await page.keyboard.type("lo");
    },
    ["hello", "helo", ""],
  ],
  [
    "a word that was selected and replaced comes back",
    async (page) => {
      await page.keyboard.type("one");
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type("xy");
    },
    ["xy", "one", ""],
  ],
  [
    "pasting begins a new step",
    async (page) => {
      await page.keyboard.type("ab");
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.press("ControlOrMeta+C");
      await page.keyboard.press("End");
      await page.keyboard.press("ControlOrMeta+V");
      await page.keyboard.type("cd");
    },
    ["ababcd", "ab", ""],
  ],
  [
    "an IME that replaces its letters stays in the step",
    async (page) => {
      const ime = await page.context().newCDPSession(page);
      for (const text of ["k", "か", "かn", "かん", "漢"]) {
        const end = text.length;
        await ime.send("Input.imeSetComposition", { text, selectionStart: end, selectionEnd: end });
      }
      await ime.send("Input.insertText", { text: "漢" });
      await page.keyboard.type("ab");
    },
    ["漢ab", ""],
  ],
];

test.describe("undo of typed text", () => {
  for (const [name, act, shown] of cases) {
    test(name, async ({ page, browserName }) => {
      test.skip(name.includes("IME") && browserName !== "chromium", "Only Chromium lets a test write with an IME");
      await openForm(page);
      await act(page);
      expect(await clickAll(page, "#undo")).toEqual(shown);
      expect(await clickAll(page, "#redo")).toEqual([...shown].reverse());
    });
  }

  test("the page shows which step it is", async ({ page }) => {
    await openForm(page);
    const step = page.locator("undo-form output");
    await expect(step).toHaveText("0 / 0");
    await page.keyboard.type("ab");
    await expect(step).toHaveText("1 / 1");
    await page.keyboard.press("Backspace");
    await expect(step).toHaveText("2 / 2");
    await page.locator("#undo").click();
    await expect(step).toHaveText("1 / 2");
  });
});
