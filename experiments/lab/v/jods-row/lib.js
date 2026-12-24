import { store } from "jods";
import { JodsElement, define } from "jods/element";
import { html, row as alone } from "jods/html";
let n = 0;
/** One element that draws `render`. */
const mount = (root, render) => {
  const name = "x-app" + n++;
  define(name, class extends JodsElement { render() { return render(); } });
  root.append(document.createElement(name));
};
export { store, html, mount, alone };
