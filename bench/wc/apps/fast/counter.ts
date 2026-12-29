import { FASTElement, customElement, html, observable } from "@microsoft/fast-element";

@customElement({
  name: "my-counter",
  template: html<MyCounter>`<button @click="${(x) => x.count++}">${(x) => x.count}</button>`,
})
class MyCounter extends FASTElement {
  @observable count = 0;
}
