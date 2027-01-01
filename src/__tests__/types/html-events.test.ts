import { describe, expect, expectTypeOf, it } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

// The types are checked by `pnpm type-check`: a wrong one fails there.
describe("html: types of event handlers", () => {
  const s = { draft: "", size: 0 };

  it("reads an input without a type or a cast", () => {
    const root = document.createElement("div");
    render(root, html`<input @input=${(e) => (s.draft = e.target.value)} />`);
    const input = root.querySelector("input")!;
    input.value = "acorn";
    input.dispatchEvent(new Event("input"));
    flush();
    expect(s.draft).toBe("acorn");
  });

  it("knows the event, and what special events add to it", () => {
    void html`<form
      @submit=${(e) => e.preventDefault()}
      @keydown=${(e) => e.key === "Enter"}
      @pointerdown=${({ clientX }) => clientX + 1}
      @pick=${(e) => e.detail.id}
      @input=${(e) => e.data}
      @submit=${(e) => e.submitter}
      @wheel=${(e) => e.deltaY}
      @touchstart=${(e) => e.touches.length}
      @copy=${(e) => e.clipboardData}
      @toggle=${(e) => e.newState}
      @transitionend=${(e) => e.propertyName}
      @animationend=${(e) => e.animationName}
      @x=${(e) => expectTypeOf(e.preventDefault).toEqualTypeOf<() => void>()}
    ></form>`;
    const typo = (): void => {
      void html`<form
        @submit=${(e) => {
          // @ts-expect-error a typing mistake is not a method of the event
          e.preventDefualt();
        }}
      ></form>`;
    };
    expect(typeof typo).toBe("function");
  });

  it("still takes handlers with a type, and handlers without an event", () => {
    const onInput = (e: Event) =>
      (s.draft = (e.target as HTMLInputElement).value);
    void html`<input
      @input=${onInput}
      @keydown=${(e: KeyboardEvent) => e.key}
      @resize=${(e: CustomEvent<number>) => (s.size = e.detail)}
      @blur=${() => s.size++}
      @focus=${async () => {}}
    />`;
  });

  it("still takes every other value", () => {
    const some: unknown = 1;
    const nothing = (): void => {};
    const inner = <T>(value: T) => html`<b>${value}</b>`;
    void html`<x-chart
      .format=${(n: number, unit: string) => n + unit}
      .data=${{ a: [1] }}
      ?hidden=${false}
      title=${null}
    >
      ${some}${nothing()}${undefined}${inner(1)}${[1, 2].map(
        (n) => html`<i>${n}</i>`,
      )}
    </x-chart>`;
  });
});
