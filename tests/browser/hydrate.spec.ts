import { expect, test } from "@playwright/test";
import { waitReady } from "./helpers";

test.describe("html/hydrate (Chromium + dist/)", () => {
  test("adopts SSR markup without clobbering typed input, then patches reactively", async ({
    page,
  }) => {
    await page.goto("/tests/browser/fixtures/hydrate.html");
    await waitReady(page, "__hydrate");

    // User types into the live SSR input before the custom element upgrades.
    await page.fill("#draft", "typed-before-hydrate");
    await page.focus("#draft");

    const mounted = await page.evaluate(async () => {
      const hyd = window as unknown as {
        __hydrate: {
          mount: () => Promise<{ value: string | null; draft: string }>;
          state: { label: string; draft: string };
        };
      };
      return hyd.__hydrate.mount();
    });

    expect(mounted.value).toBe("typed-before-hydrate");
    expect(mounted.draft).toBe("typed-before-hydrate");

    const afterLabel = await page.evaluate(async () => {
      const input = document.querySelector("#draft") as HTMLInputElement;
      input.focus();
      (input as unknown as { __mark?: string }).__mark = "live";
      const hyd = (
        window as unknown as {
          __hydrate: { state: { label: string; draft: string } };
        }
      ).__hydrate;
      hyd.state.label = "Full name";
      await new Promise((r) => setTimeout(r, 0));
      const again = document.querySelector("#draft") as HTMLInputElement;
      return {
        sameInput: again === input,
        mark: (again as unknown as { __mark?: string }).__mark,
        value: again.value,
        focused: document.activeElement === again,
        label: document.querySelector("#label-text")?.textContent ?? null,
        draft: hyd.state.draft,
      };
    });

    expect(afterLabel.sameInput).toBe(true);
    expect(afterLabel.mark).toBe("live");
    expect(afterLabel.value).toBe("typed-before-hydrate");
    expect(afterLabel.focused).toBe(true);
    expect(afterLabel.label).toBe("Full name");
    expect(afterLabel.draft).toBe("typed-before-hydrate");

    await page.fill("#draft", "typed-after-hydrate");
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (
              window as unknown as {
                __hydrate: { state: { draft: string } };
              }
            ).__hydrate.state.draft
        )
      )
      .toBe("typed-after-hydrate");

    const afterStoreWrite = await page.evaluate(async () => {
      const input = document.querySelector("#draft") as HTMLInputElement;
      input.focus();
      input.setSelectionRange(6, 6);
      const hyd = (
        window as unknown as {
          __hydrate: { state: { draft: string } };
        }
      ).__hydrate;
      hyd.state.draft = "patched-by-store";
      await new Promise((r) => setTimeout(r, 0));
      const again = document.querySelector("#draft") as HTMLInputElement;
      return {
        sameInput: again === input,
        value: again.value,
        focused: document.activeElement === again,
      };
    });

    expect(afterStoreWrite.sameInput).toBe(true);
    expect(afterStoreWrite.value).toBe("patched-by-store");
    expect(afterStoreWrite.focused).toBe(true);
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
