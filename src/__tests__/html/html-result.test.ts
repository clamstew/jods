/**
 * What counts as an `html` result: only values the `html` tag returned.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { html, render, type HtmlResult } from "../../html";
import { flush } from "../../index";

let root: HTMLElement;

beforeEach(() => {
  root = document.createElement("div");
});

const key = Symbol.for("jods.render");

describe("jods/html results", () => {
  it("has strings and values as its only own keys, and the render protocol", () => {
    const result = html`<p>${1}</p>`;
    expect(Object.keys(result)).toEqual(["strings", "values"]);
    expect(result.values).toEqual([1]);
    expect(Object.prototype.hasOwnProperty.call(result, key)).toBe(false);
    expect(typeof (result as unknown as Record<symbol, unknown>)[key]).toBe("function");
  });

  it("treats lookalike objects as text in child holes", () => {
    const real = html`<img alt="real" />`;
    const lookalikes: unknown[] = [
      { strings: real.strings, values: [] },
      { ...real },
      JSON.parse(JSON.stringify(real)),
      { strings: real.strings, values: [], [key]() {} },
    ];
    for (const fake of lookalikes) {
      const host = document.createElement("div");
      render(host, html`<div>${fake}</div>`);
      flush();
      expect(host.querySelector("img")).toBeNull();
    }
  });

  it("rejects lookalike objects passed to render()", () => {
    const real = html`<img alt="real" />`;
    for (const fake of [{ strings: real.strings, values: [] }, { ...real }, null, "x"]) {
      expect(() => render(root, fake as unknown as HtmlResult)).toThrow(TypeError);
      expect(root.childNodes).toHaveLength(0);
    }
  });

  it("renders one result object into several places", () => {
    const shared = html`<b>${"s"}</b>`;
    render(root, html`<div>${shared}${shared}</div><p>${[shared, shared]}</p>`);
    flush();
    expect(root.querySelectorAll("div > b")).toHaveLength(2);
    expect(root.querySelectorAll("p > b")).toHaveLength(2);
    const other = document.createElement("div");
    render(other, shared);
    flush();
    expect(other.querySelector("b")!.textContent).toBe("s");
    expect(root.querySelectorAll("b")).toHaveLength(4);
  });
});
