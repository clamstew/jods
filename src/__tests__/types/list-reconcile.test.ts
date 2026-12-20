/**
 * Compile-time check: reconcileList accepts typed items, keys, and row nodes.
 */
import { describe, it, expect } from "vitest";
import { reconcileList, type ListKeyFn, type ListRenderFn } from "../../list";

describe("jods/list types", () => {
  it("accepts typed key and render callbacks", () => {
    type Item = { id: number; text: string };
    const keyOf: ListKeyFn<Item> = (item) => item.id;
    const render: ListRenderFn<Item, HTMLLIElement> = (item, _index, node) => {
      const li = node ?? document.createElement("li");
      li.textContent = item.text;
      return li;
    };
    const ul = document.createElement("ul");
    reconcileList(ul, [{ id: 1, text: "a" }], keyOf, render);
    expect(ul.children).toHaveLength(1);
    expect(ul.firstElementChild!.textContent).toBe("a");
  });
});
