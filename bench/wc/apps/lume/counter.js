import { Element } from "@lume/element";
import { createSignal } from "solid-js";
import html from "solid-js/html";

const [count, setCount] = createSignal(0);

class MyCounter extends Element {
  static elementName = "my-counter";
  template = () => html`<button onclick=${() => setCount(count() + 1)}>${count}</button>`;
}
MyCounter.defineElement();
