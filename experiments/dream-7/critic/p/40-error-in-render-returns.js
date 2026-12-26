// The first drawing fails (no data yet). Then the data comes. faq.md#nothing-shows
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ user: null });
class X extends JodsElement { render() { return html`<p>${s.user.name}</p>`; } onrender() {} }
X.define("x-app"); app.append(document.createElement("x-app"));
setTimeout(() => { s.user = { name: "Ann" }; }, 20);
