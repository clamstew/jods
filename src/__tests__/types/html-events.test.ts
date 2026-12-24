import { describe, expect, expectTypeOf, it } from "vitest";
import { html, render } from "../../html";

// The types are checked by `pnpm type-check`: a wrong one fails there.
describe("html: types of event handlers", () => {
  const s = { draft: "", size: 0 };

  it("reads an input without a type or a cast", () => {
    const root = document.createElement("div");
    render(root, html`<input @input=${(e) => (s.draft = e.target.value)} />`);
    const input = root.querySelector("input")!;
    input.value = "acorn";
    input.dispatchEvent(new Event("input"));
    expect(s.draft).toBe("acorn");
  });

  it("knows the event itself", () => {
    html`<form @submit=${(e) => e.preventDefault()}></form>`;
    // @ts-expect-error a typo
    html`<form @submit=${(e) => e.preventDefalt()}></form>`;
    html`<p @x=${(e) => expectTypeOf(e).toExtend<Event>()}></p>`;
  });

  it("still takes handlers with a type, and handlers without an event", () => {
    const onInput = (e: Event) =>
      (s.draft = (e.target as HTMLInputElement).value);
    html`<input
      @input=${onInput}
      @keydown=${(e: KeyboardEvent) => e.key}
      @resize=${(e: CustomEvent<number>) => (s.size = e.detail)}
      @blur=${() => s.size++}
      @focus=${async () => {}}
    />`;
  });

  it("still takes every other value", () => {
    const some: unknown = 1;
    const inner = <T>(value: T) => html`<b>${value}</b>`;
    html`<x-chart
      .format=${(n: number, unit: string) => n + unit}
      .data=${{ a: [1] }}
      ?hidden=${false}
      title=${null}
    >
      ${some}${undefined}${inner(1)}${[1, 2].map((n) => html`<i>${n}</i>`)}
    </x-chart>`;
  });
});
