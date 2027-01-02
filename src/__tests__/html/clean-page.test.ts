import { describe, expect, it } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

describe("jods/html leaves the page clean", () => {
  it("puts no comments and no attributes of its own in the page", () => {
    const box = document.createElement("div");
    const draw = (rows: number[], name: string | null) =>
      render(box, html`<p title=${name}>${name}</p><ul>${rows.map((n) => html`<li key=${n}><b>${n}</b>: ${n * 2}</li>`)}</ul>`);
    draw([1, 2], "a");
    flush();
    expect(box.innerHTML).toBe('<p title="a">a</p><ul><li><b>1</b>: 2</li><li><b>2</b>: 4</li></ul>');
    draw([2], null);
    flush();
    expect(box.innerHTML).toBe("<p></p><ul><li><b>2</b>: 4</li></ul>");
  });

  it("says what is wrong when render() gets something else", () => {
    expect(() => render(document.createElement("div"), "<p>text</p>" as never)).toThrow("html`...` result required");
  });
});
