// "Is this one selected?" with Object.hasOwn
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ picked: {} });
class X extends JodsElement { render() { return html`milk: ${Object.hasOwn(s.picked, "milk") ? "picked" : "not picked"}`; } }
X.define("x-app"); app.append(document.createElement("x-app"));
setTimeout(() => { s.picked.milk = true; }, 20);
