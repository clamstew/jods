// A write inside of render: count how often it drew
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ draws: 0, name: "Ann" });
class X extends JodsElement { render() { s.draws++; return html`${s.name}`; } }
X.define("x-app"); app.append(document.createElement("x-app"));
