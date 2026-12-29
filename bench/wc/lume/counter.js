import { Element, element, numberAttribute } from "@lume/element";
import html from "solid-js/html";

export const MyCounter = element("my-counter")(
  class extends Element {
    static observedAttributeHandlers = {
      count: numberAttribute,
    };

    count = 0;

    template = () => html`
      <button onclick=${() => this.count++}>+</button>
      <b>${() => this.count}</b>
    `;
  },
);
