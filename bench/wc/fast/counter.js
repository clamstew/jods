import { FASTElement, html, observable } from "@microsoft/fast-element";

class MyCounter extends FASTElement {
  constructor() {
    super();
    this.count = 0;
  }
}
observable(MyCounter.prototype, "count");

MyCounter.define({
  name: "my-counter",
  template: html`
    <button @click=${(x) => x.count++}>+</button>
    <b>${(x) => x.count}</b>
  `,
});
