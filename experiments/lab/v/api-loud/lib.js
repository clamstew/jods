import { store } from "./jods/index.js";
import { JodsElement, define } from "./jods/element.js";
import { html } from "./jods/html.js";
let n = 0;
/** One element that draws `render`. */
const mount = (root, render) => {
  const name = "x-app" + n++;
  define(name, class extends JodsElement { render() { return render(); } });
  root.append(document.createElement(name));
};
export { store, html, mount };
