/**
 * Compile-time check: JodsElement subclasses can return html`...` from render()
 * without casts. Imperative void render() still typechecks.
 */
import { describe, it, expect } from "vitest";
import { JodsElement } from "../../element";
import { html, type HtmlResult } from "../../html";
import { flush } from "../../index";

describe("JodsElement html render types", () => {
  it("accepts html`...` and void render() returns", () => {
    class HtmlCounter extends JodsElement {
      render() {
        return html`<b>1</b>`;
      }
    }
    class VoidCounter extends JodsElement {
      render() {
        this.textContent = "1";
      }
    }
    class TypedHtml extends JodsElement {
      render(): HtmlResult {
        return html`<i>2</i>`;
      }
    }
    flush();
    expect(HtmlCounter).toBeTypeOf("function");
    expect(VoidCounter).toBeTypeOf("function");
    expect(TypedHtml).toBeTypeOf("function");
  });
});
