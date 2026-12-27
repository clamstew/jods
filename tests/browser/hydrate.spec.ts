import { expect, test, waitReady } from "./helpers";

test.describe("html/hydrate (Chromium + dist/)", () => {
  test("adopts SSR markup without clobbering typed input, then patches reactively", async ({
    page,
  }) => {
    await page.goto("/tests/browser/fixtures/hydrate.html");
    await waitReady(page, "__hydrate");

    // Capture the original SSR input before the custom element is defined.
    await page.evaluate(() => {
      (window as any).__beforeInput = document.querySelector("#draft");
      (window as any).__beforeHost = document.querySelector("hy-form");
    });
    expect(await page.evaluate(() => customElements.get("hy-form") === undefined)).toBe(true);

    await page.locator("#draft").focus();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("typed-before-hydrate");
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("Shift+ArrowRight");

    const snapshot = () =>
      page.evaluate(() => {
        const before = (window as any).__beforeInput as HTMLInputElement;
        const input = document.querySelector("#draft") as HTMLInputElement;
        const hyd = (window as any).__hydrate;
        return {
          sameInput: input === before,
          sameHost: document.querySelector("hy-form") === (window as any).__beforeHost,
          upgraded: customElements.get("hy-form") !== undefined,
          focused: document.activeElement === before,
          value: input.value,
          sel: [input.selectionStart, input.selectionEnd],
          label: document.querySelector("#label-text")?.textContent ?? null,
          draft: hyd.state.draft as string,
        };
      });

    const before = await snapshot();
    expect(before).toEqual({
      sameInput: true,
      sameHost: true,
      upgraded: false,
      focused: true,
      value: "typed-before-hydrate",
      sel: [3, 6],
      label: "Name",
      draft: "server",
    });

    await page.evaluate(() => (window as any).__hydrate.mount());

    // Hydration adopts the same node and keeps focus, value, and caret.
    // The store still holds the server value: the fixture did not copy the input into it.
    const hydrated = { ...before, upgraded: true };
    expect(await snapshot()).toEqual(hydrated);

    await page.evaluate(async () => {
      (window as any).__hydrate.state.label = "Full name";
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(await snapshot()).toEqual({ ...hydrated, label: "Full name" });

    await page.fill("#draft", "typed-after-hydrate");
    await expect
      .poll(async () => page.evaluate(() => (window as any).__hydrate.state.draft))
      .toBe("typed-after-hydrate");

    const afterStoreWrite = await page.evaluate(async () => {
      const input = (window as any).__beforeInput as HTMLInputElement;
      input.focus();
      input.setSelectionRange(6, 6);
      (window as any).__hydrate.state.draft = "typed-after-hydrate!";
      await new Promise((r) => setTimeout(r, 0));
      const again = document.querySelector("#draft") as HTMLInputElement;
      return {
        sameInput: again === input,
        value: again.value,
        focused: document.activeElement === again,
        sel: [again.selectionStart, again.selectionEnd],
      };
    });

    expect(afterStoreWrite).toEqual({
      sameInput: true,
      value: "typed-after-hydrate!",
      focused: true,
      sel: [6, 6],
    });
  });

  test("shell hydrate via evaluate adopts static HTML and wires @click", async ({
    page,
  }) => {
    await page.goto("/tests/browser/fixtures/shell.html");
    const result = await page.evaluate(async () => {
      const { store } = await import("jods");
      const { JodsElement, define } = await import("jods/element");
      const { html } = await import("jods/html/hydrate");

      const count = store({ n: 0 });
      const tag = `hy-click-${Math.random().toString(36).slice(2, 8)}`;

      class Counter extends JodsElement {
        static hydrate = true;
        render() {
          return html`<button id="btn" @click=${() => count.n++}>${count.n}</button>`;
        }
      }
      define(tag, Counter);

      const el = document.createElement(tag);
      el.innerHTML = `<button id="btn">0</button>`;
      const button = el.querySelector("#btn") as HTMLButtonElement;
      document.getElementById("root")!.appendChild(el);
      await new Promise((r) => setTimeout(r, 0));

      button.click();
      await new Promise((r) => setTimeout(r, 0));

      count.n = 4;
      await new Promise((r) => setTimeout(r, 0));

      return {
        sameButton: el.querySelector("#btn") === button,
        text: button.textContent,
        n: count.n,
      };
    });

    expect(result.sameButton).toBe(true);
    expect(result.n).toBe(4);
    expect(result.text).toBe("4");
  });
});
