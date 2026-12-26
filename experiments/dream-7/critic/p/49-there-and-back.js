// A row gets a new value and the old one back before the page draws (a drag that ends where it began)
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ at: 1 }); let draws = 0;
class X extends JodsElement { render() { draws++; return html`${s.at}`; } }
X.define("x-app"); app.append(document.createElement("x-app")); draws = 0;
s.at = 2; s.at = 1; await new Promise((r) => setTimeout(r)); console.log("draws:", draws);
