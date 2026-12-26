// An element leaves the page, data changes, it comes back. And it is moved
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ n: 1 }), log = [];
class X extends JodsElement { onconnect() { log.push("in"); } ondisconnect() { log.push("out"); } render() { log.push("draw"); return html`<b>${s.n}</b>`; } }
X.define("x-app"); const x = document.createElement("x-app"); app.append(x);
x.remove(); s.n = 2; await Promise.resolve(); app.append(x); await Promise.resolve(); s.n = 3; app.append(x); await Promise.resolve();
console.log(log.join(" "), "|", x.textContent);
