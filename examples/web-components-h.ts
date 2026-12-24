/**
 * Optional `jods/h` hyperscript + `jods/element`.
 *
 * Return a `Node` or `Node[]` from `render()`. A function, such as
 * `() => counter.count`, is live: only that text changes, so `render()` runs
 * once and the buttons keep their focus.
 *
 * Run in a browser after building:
 *   import from "../dist/index.js", "../dist/element.js", and "../dist/h.js"
 */
import { store } from "../dist/index.js";
import { JodsElement } from "../dist/element.js";
import { h } from "../dist/h.js";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  render() {
    return [
      h("button", { onclick: () => counter.count-- }, "-"),
      h("b", null, () => counter.count),
      h("button", { onclick: () => counter.count++ }, "+"),
    ];
  }
}

XCounter.define("x-counter-h");
document.body.append(new XCounter());
