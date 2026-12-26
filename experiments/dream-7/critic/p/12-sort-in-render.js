// sort() in place in render(). The docs say "sort a copy", many forget it
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ items: [3, 1, 2] });
class X extends JodsElement { render() { return html`${s.items.length} things: ${s.items.sort().join(" ")}`; } }
X.define("x-app"); app.append(document.createElement("x-app"));
