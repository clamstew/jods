/**
 * Optional `jods/h` hyperscript + `jods/element`.
 *
 * Run in a browser after building:
 *   import from "../dist/index.js", "../dist/element.js", and "../dist/h.js"
 */
import { store } from "../dist/index.js";
import { JodsElement, define } from "../dist/element.js";
import { h } from "../dist/h.js";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  store = counter;
  declare b: HTMLElement;

  build(root: ParentNode) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      this.b,
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }

  render() {
    this.b.textContent = String(counter.count);
  }
}

define("x-counter-h", XCounter);
document.body.append(new XCounter());
