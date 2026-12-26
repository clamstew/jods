// A form that saves with @change. Something else in the same object ticks (a clock, who is online, a progress).
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ name: "Ann", online: 3 });
class Profile extends JodsElement { render() { return html`<input .value=${s.name} @change=${(e) => (s.name = e.target.value)} />`; } }
class Online extends JodsElement { render() { return html`<i>${s.online} online</i>`; } }
Profile.define("x-profile"); Online.define("x-online");
app.innerHTML = "<x-profile></x-profile><x-online></x-online>";
setInterval(() => s.online++, 100);
/*play
await page.click("input"); await page.keyboard.press("End"); await page.keyboard.type(" Smith-Jones", { delay: 40 });
say("typed 'Ann Smith-Jones', the field shows:", await page.inputValue("input"));
*/
