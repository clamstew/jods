import { afterEach, expect, it, vi } from "vitest";
import { define, JodsElement } from "../../element";
import { html } from "../../html";
import { flush, store } from "../../index";

afterEach(() => void vi.restoreAllMocks());

const mount = (tag: string, render: () => any) => {
  class El extends JodsElement {}
  El.prototype.render = render;
  El.define(tag);
  document.body.append(document.createElement(tag));
};

it("warns once when render() returns a list of html templates", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  mount("bare-list-a", () => ["a", "b"].map((x) => html`<li>${x}</li>`));
  flush();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0][0]).toContain("Return html`${list}` instead");
});

it("warns once when render() returns a function, as components of some other libraries do", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {}), s = store({ n: 0 });
  define("bare-function", () => {
    const { n } = s; // so it runs again, and says it only once
    return (() => html`<b>${n}</b>`) as any;
  });
  document.body.append(document.createElement("bare-function"));
  s.n++;
  flush();
  expect(document.querySelector("bare-function")!.textContent).toBe("");
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0][0]).toContain("Return html`...` itself");
});

it("does not warn for a template with a list, or for a list of nodes and text", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  mount("bare-list-b", () => html`${["a", "b"].map((x) => html`<li>${x}</li>`)}`);
  mount("bare-list-c", () => [document.createElement("b"), "text", null, ["more"]]);
  flush();
  expect(warn).not.toHaveBeenCalled();
});
