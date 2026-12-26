// One element has an error. Do the others go on?
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ user: { name: "Ann" }, count: 0 });
class Bad extends JodsElement { render() { return html`<p>${s.user.name}</p>`; } }
class Good extends JodsElement { render() { return html`<b>count ${s.count}</b>`; } }
Bad.define("x-bad"); Good.define("x-good");
app.innerHTML = "<x-bad></x-bad><x-good></x-good>";
await Promise.resolve();
s.user = null; s.count = 1;
/*play
say("page:", await text());
*/
