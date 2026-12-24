import { store, JodsElement, define, html } from "./jods/index.js";
let n = 0;
export const mount = (root, render) => {
  const name = "x-app" + n++;
  define(name, class extends JodsElement { render() { return render(); } });
  root.append(document.createElement(name));
};
export { store, html };
