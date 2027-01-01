import { expect, test, openShell } from "./helpers";

test.describe("jods/html each() (Chromium + dist/)", () => {
  test("keyed each() keeps node identity, focus, and updates one row", async ({ page }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { store } = await import("jods");
      const { JodsElement } = await import("jods/element");
      const { html, each } = await import("jods/html");
      const s = store({
        rows: [
          { id: "a", label: "Alpha" },
          { id: "b", label: "Bravo" },
          { id: "c", label: "Charlie" },
        ],
      });
      class App extends JodsElement {
        render() {
          return html`<ul>${each(
            s.rows,
            (row: { id: string }) => row.id,
            (row: { id: string; label: string }) =>
              html`<li key=${row.id} data-id=${row.id}><input .value=${row.label} /></li>`
          )}</ul>`;
        }
      }
      App.define("each-app");
      const el = document.createElement("each-app");
      document.getElementById("root")!.append(el);
      await new Promise((done) => setTimeout(done));
      const inputB = el.querySelector('[data-id="b"] input') as HTMLInputElement;
      inputB.focus();
      inputB.setSelectionRange(2, 4);
      const nodeB = el.querySelector('[data-id="b"]');
      s.rows.reverse();
      await new Promise((done) => setTimeout(done));
      const afterReverse = {
        sameLi: el.querySelector('[data-id="b"]') === nodeB,
        focused: document.activeElement === inputB,
        order: [...el.querySelectorAll("li")].map((li) => li.getAttribute("data-id")),
      };
      s.rows[1].label = "Brave";
      await new Promise((done) => setTimeout(done));
      return {
        afterReverse,
        afterEdit: {
          value: (el.querySelector('[data-id="b"] input') as HTMLInputElement).value,
          sameInput: el.querySelector('[data-id="b"] input') === inputB,
        },
      };
    });
    expect(result.afterReverse.sameLi).toBe(true);
    expect(result.afterReverse.focused).toBe(true);
    expect(result.afterReverse.order).toEqual(["c", "b", "a"]);
    expect(result.afterEdit.sameInput).toBe(true);
    expect(result.afterEdit.value).toBe("Brave");
  });
});
