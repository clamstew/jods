import { FASTElement, html, observable } from "@microsoft/fast-element";

class MyCounter extends FASTElement {
  constructor() {
    super();
    this.count = 0;
  }

  increment() {
    this.count++;
  }
}

observable(MyCounter.prototype, "count");

MyCounter.define({
  name: "my-counter",
  template: html`
    <button @click="${(x) => x.increment()}">+</button>
    <b>${(x) => x.count}</b>
  `,
});
