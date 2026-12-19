/**
 * Optional `jods/html` tagged templates + `jods/element`.
 *
 * Keep the template at one call site so `render` can update in place.
 *
 * Run in a browser after building:
 *   import from "../dist/index.js", "../dist/element.js", and "../dist/html.js"
 */
import { store } from "../dist/index.js";
import { JodsElement, define } from "../dist/element.js";
import { html, render } from "../dist/html.js";

const counter = store({ count: 0 });

const view = () => html`
  <button @click=${() => counter.count--}>-</button>
  <b>${counter.count}</b>
  <button @click=${() => counter.count++}>+</button>
`;

class XCounter extends JodsElement {
  store = counter;
  render() {
    render(this.root, view());
  }
}

define("x-counter-html", XCounter);
document.body.append(new XCounter());
