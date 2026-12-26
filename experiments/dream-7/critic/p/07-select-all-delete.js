// docs/time-travel-debugging.md#steps: "deleting more than one letter at once begins a new step, so that undo can bring the text back"
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { history } from "jods/history";
const note = store({ text: "" }), h = history(note);
class X extends JodsElement { render() { return html`<textarea .value=${note.text} @input=${(e) => (note.text = e.target.value)}></textarea><button @click=${h.undo}>Undo</button>`; } }
X.define("x-app"); app.append(document.createElement("x-app"));
/*play
await page.click("textarea"); await page.keyboard.type("a long text that someone wrote");
await page.keyboard.press("Control+A"); await page.keyboard.press("Delete"); await page.click("button"); await sleep(50);
say("after undo:", await page.inputValue("textarea"));
*/
