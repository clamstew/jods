import { expect, test, openShell } from "./helpers";

test.describe("html / h / list (Chromium + dist/)", () => {
  test("keyed jods/html keeps input node identity focus and caret", async ({
    page,
  }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { html, render } = await import("jods/html");
      const root = document.getElementById("root")!;

      type Item = { id: string; label: string };
      let items: Item[] = [
        { id: "a", label: "Alpha" },
        { id: "b", label: "Bravo" },
        { id: "c", label: "Charlie" },
      ];

      const view = () => html`
        <ul>
          ${items.map(
            (item) => html`<li key=${item.id} data-id=${item.id}>
              <input .value=${item.label} />
            </li>`
          )}
        </ul>
      `;

      render(root, view());
      const inputB = root.querySelector(
        '[data-id="b"] input'
      ) as HTMLInputElement;
      inputB.focus();
      inputB.setSelectionRange(2, 4);
      const nodeB = root.querySelector('[data-id="b"]');

      items = [items[2], items[1], items[0]];
      render(root, view());

      const inputAfter = root.querySelector(
        '[data-id="b"] input'
      ) as HTMLInputElement;
      const reorder = {
        sameLi: root.querySelector('[data-id="b"]') === nodeB,
        sameInput: inputAfter === inputB,
        focused: document.activeElement === inputB,
        sel: [inputAfter.selectionStart, inputAfter.selectionEnd],
        order: [...root.querySelectorAll("li")].map((li) =>
          li.getAttribute("data-id")
        ),
      };

      items = [
        { id: "z", label: "Zulu" },
        items[0],
        items[1],
        items[2],
        { id: "d", label: "Delta" },
      ];
      // Update the focused row's label away from the caret region.
      items[2] = { id: "b", label: "Brave" };
      render(root, view());

      return {
        reorder,
        afterInsert: {
          sameInput: root.querySelector('[data-id="b"] input') === inputB,
          focused: document.activeElement === inputB,
          value: inputB.value,
          sel: [inputB.selectionStart, inputB.selectionEnd],
          order: [...root.querySelectorAll("li")].map((li) =>
            li.getAttribute("data-id")
          ),
        },
      };
    });

    expect(result.reorder.sameLi).toBe(true);
    expect(result.reorder.sameInput).toBe(true);
    expect(result.reorder.focused).toBe(true);
    expect(result.reorder.sel).toEqual([2, 4]);
    expect(result.reorder.order).toEqual(["c", "b", "a"]);
    expect(result.afterInsert.sameInput).toBe(true);
    expect(result.afterInsert.focused).toBe(true);
    expect(result.afterInsert.value).toBe("Brave");
    expect(result.afterInsert.sel).toEqual([2, 4]);
    expect(result.afterInsert.order).toEqual(["z", "c", "b", "a", "d"]);
  });

  test("jods/h rows reused via reconcileList keep input node focus and caret", async ({
    page,
  }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { h } = await import("jods/h");
      const { reconcileList } = await import("jods/list");
      const root = document.getElementById("root")!;
      const ul = document.createElement("ul");
      root.appendChild(ul);

      type Item = { id: string; label: string };
      const paint = (items: Item[]) =>
        reconcileList(ul, items, (item) => item.id, (item, _i, node) => {
          if (node) {
            const input = (node as HTMLLIElement).querySelector(
              "input"
            ) as HTMLInputElement;
            if (input.value !== item.label) input.value = item.label;
            return node;
          }
          return h(
            "li",
            { "data-id": item.id },
            h("input", { ".value": item.label })
          ) as HTMLLIElement;
        });

      paint([
        { id: "a", label: "A" },
        { id: "b", label: "B" },
        { id: "c", label: "C" },
      ]);
      const input = root.querySelector(
        '[data-id="b"] input'
      ) as HTMLInputElement;
      input.focus();
      input.setSelectionRange(1, 1);
      const li = root.querySelector('[data-id="b"]');

      paint([
        { id: "c", label: "C" },
        { id: "b", label: "B" },
        { id: "a", label: "A" },
      ]);

      return {
        sameLi: root.querySelector('[data-id="b"]') === li,
        sameInput: root.querySelector('[data-id="b"] input') === input,
        focused: document.activeElement === input,
        value: input.value,
        sel: [input.selectionStart, input.selectionEnd],
        order: [...root.querySelectorAll("li")].map((n) =>
          (n as HTMLElement).dataset.id
        ),
      };
    });

    expect(result.sameLi).toBe(true);
    expect(result.sameInput).toBe(true);
    expect(result.focused).toBe(true);
    expect(result.value).toBe("B");
    expect(result.sel).toEqual([1, 1]);
    expect(result.order).toEqual(["c", "b", "a"]);
  });

  test("jods/list reconcileList preserves input focus caret and === nodes", async ({
    page,
  }) => {
    await openShell(page);
    const result = await page.evaluate(async () => {
      const { reconcileList } = await import("jods/list");
      const root = document.getElementById("root")!;
      const ul = document.createElement("ul");
      root.appendChild(ul);

      type Item = { id: string; label: string; caption?: string };
      const row = (item: Item, _i: number, node: HTMLLIElement | undefined) => {
        const li = node ?? document.createElement("li");
        li.dataset.id = item.id;
        let input = li.querySelector("input") as HTMLInputElement | null;
        if (!input) {
          input = document.createElement("input");
          li.appendChild(input);
        }
        if (input.value !== item.label) input.value = item.label;
        let caption = li.querySelector("span");
        if (!caption) {
          caption = document.createElement("span");
          li.appendChild(caption);
        }
        caption.textContent = item.caption ?? "";
        return li;
      };

      let items: Item[] = [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
        { id: "c", label: "C" },
      ];
      reconcileList(ul, items, (item) => item.id, row);
      const nodes1 = [...ul.children] as HTMLLIElement[];
      const inputB = nodes1[1].querySelector("input") as HTMLInputElement;
      inputB.focus();
      inputB.setSelectionRange(1, 1);

      items = [items[2], items[1], items[0]];
      reconcileList(ul, items, (item) => item.id, row);
      const afterReverse = {
        nodes: [...ul.children],
        sameB: ul.children[1] === nodes1[1],
        focused: document.activeElement === inputB,
        sel: [inputB.selectionStart, inputB.selectionEnd],
      };

      items = [
        { id: "z", label: "Z" },
        items[0],
        items[1],
        items[2],
      ];
      reconcileList(ul, items, (item) => item.id, row);

      const afterInsertSel = [inputB.selectionStart, inputB.selectionEnd];

      // Update the focused row without directly assigning its native input value,
      // which would move the caret to the end of the field.
      items = items.map((it) =>
        it.id === "b" ? { id: "b", label: "B", caption: "Bee" } : it
      );
      reconcileList(ul, items, (item) => item.id, row);

      return {
        afterInsertSel,
        afterReverse: {
          order: afterReverse.nodes.map(
            (n) => (n as HTMLElement).dataset.id
          ),
          sameB: afterReverse.sameB,
          focused: afterReverse.focused,
          sel: afterReverse.sel,
        },
        afterInsertUpdate: {
          order: [...ul.children].map((n) => (n as HTMLElement).dataset.id),
          sameInput: ul.querySelector('[data-id="b"] input') === inputB,
          focused: document.activeElement === inputB,
          value: inputB.value,
          caption: inputB.parentElement?.querySelector("span")?.textContent,
          sel: [inputB.selectionStart, inputB.selectionEnd],
        },
      };
    });

    expect(result.afterReverse.order).toEqual(["c", "b", "a"]);
    expect(result.afterReverse.sameB).toBe(true);
    expect(result.afterReverse.focused).toBe(true);
    expect(result.afterReverse.sel).toEqual([1, 1]);
    expect(result.afterInsertUpdate.order).toEqual(["z", "c", "b", "a"]);
    expect(result.afterInsertUpdate.sameInput).toBe(true);
    expect(result.afterInsertUpdate.focused).toBe(true);
    expect(result.afterInsertUpdate.value).toBe("B");
    expect(result.afterInsertUpdate.caption).toBe("Bee");
    expect(result.afterInsertSel).toEqual([1, 1]);
    expect(result.afterInsertUpdate.sel).toEqual([1, 1]);
  });
});
