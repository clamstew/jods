import { Element, element, numberAttribute } from "@lume/element";
import html from "solid-js/html";

@element("my-counter")
class MyCounter extends Element {
  @numberAttribute count = 0;

  template = () => html`
    <button onclick=${() => this.count++}>+</button>
    <b>${() => this.count}</b>
  `;
}
