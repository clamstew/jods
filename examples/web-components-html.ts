/**
 * Optional `jods/html` tagged templates + `jods/element`.
 *
 * Return `html\`...\`` from `render()`. Keep the template at one call site
 * so later paints update in place.
 *
 * Run in a browser after building:
 *   import from "../dist/index.js", "../dist/element.js", and "../dist/html.js"
 */
import { store } from "../dist/index.js";
import { JodsElement, define } from "../dist/element.js";
import { html } from "../dist/html.js";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  store = counter;
  render() {
    return html`
      <button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>
    `;
  }
}

define("x-counter-html", XCounter);
document.body.append(new XCounter());
