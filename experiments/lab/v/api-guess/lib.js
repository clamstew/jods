import { store } from "./jods/index.js";
import { define, html } from "./jods/index.js";
let n = 0;
/** One element that draws `render`. */
const mount = (root, render) => {
  const name = "x-app" + n++;
  define(name, render);
  root.append(document.createElement(name));
};
export { store, html, mount };
