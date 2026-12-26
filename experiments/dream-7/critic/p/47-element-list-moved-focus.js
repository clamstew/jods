// A dialog reads "open", and its parent object is busy. An uncontrolled form (defaultValue) survives? A <details> or a video?
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ title: "Edit", progress: 0 }); let opened = 0;
class Dialog extends JodsElement {
  render() { return html`<h2>${s.title}</h2><input value="" />`; }
  onrender() { opened++; this.querySelector("input").focus(); this.querySelector("input").select(); } // AGENTS.d.ts: onrender() is the place for focus()
}
Dialog.define("x-dialog"); app.innerHTML = "<x-dialog></x-dialog><textarea></textarea>";
window.s = s; window.opened = () => opened;
/*play
await page.evaluate(() => { setInterval(() => s.progress++, 100); });
await page.click("textarea"); await page.keyboard.type("hello world, this is a note", { delay: 30 });
say("typed into the textarea:", await page.inputValue("textarea"), "| landed in the dialog:", await page.inputValue("input"));
*/
