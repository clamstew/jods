import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";

const counter = store({ count: 0 });

class MyCounter extends JodsElement {
  build(root) {
    this.button = h("button", { onclick: () => counter.count++ });
    root.append(this.button);
  }
  render() {
    this.button.textContent = counter.count;
  }
}
MyCounter.define("my-counter");
