import { expect, it } from "vitest";
import { store } from "../../index";
import { JodsElement } from "../../element";
import { html } from "../../html";

let n = 0;
const draw = (render: () => ReturnType<typeof html>) => {
  const tag = `svg-text-${n++}`;
  customElements.define(tag, class extends JodsElement {
    render() {
      return render();
    }
  });
  const el = document.createElement(tag);
  document.body.append(el);
  return (selector: string) => Array.from((el.shadowRoot || el).querySelectorAll(selector), (x) => x.textContent);
};

it("a title and a style in an svg can hold a value", async () => {
  const s = store({ name: "one", color: "red" });
  const see = draw(() => html`<svg><title>${s.name}</title><style>${`b { color: ${s.color} }`}</style>${html`<g><title>In ${s.name}</title></g>`}</svg><i>${s.name}</i>`);
  await 0;
  expect([see("title"), see("style"), see("i")]).toEqual([["one", "In one"], ["b { color: red }"], ["one"]]);
  s.name = "two";
  s.color = "blue";
  await 0;
  expect([see("title"), see("style"), see("i")]).toEqual([["two", "In two"], ["b { color: blue }"], ["two"]]);
});

it("after the svg, and in a foreignObject, they are text again", async () => {
  const s = store({ name: "one" });
  const see = draw(() => html`<svg><foreignObject><style>b > i {}</style><p>${s.name}</p></foreignObject><title>${s.name}</title></svg><style>a > b { }</style><i>${s.name}</i>`);
  await 0;
  expect([see("style"), see("p"), see("title"), see("i")]).toEqual([["b > i {}", "a > b { }"], ["one"], ["one"], ["one"]]);
});

it("after an svg inside another one, in a math element, and after an empty svg", async () => {
  const s = store({ name: "one" });
  const see = draw(() => html`<svg><svg><path/></svg><foreignObject/><title>${s.name}</title></svg><math><title>${s.name}</title></math><svg></math><title>${s.name}</title></svg><svg/><style>a > b { }</style><i>${s.name}</i>`);
  await 0;
  expect([see("title"), see("style"), see("i")]).toEqual([["one", "one", "one"], ["a > b { }"], ["one"]]);
});
