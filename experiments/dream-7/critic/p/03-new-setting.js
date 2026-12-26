// docs/state-persistence.md#merge: "handy for new settings: they get their start value, also for people with older data"
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { persist } from "jods/persist/local";
if (!localStorage.app) { // yesterday's version of the app
  const old = store({ items: ["a"] }); persist(old, "app"); old.items.push("b");
  setTimeout(() => location.reload(), 300);
} else { // today's version has one more key
  const s = store({ items: [], tags: ["home"], theme: "light" });
  persist(s, "app");
  class X extends JodsElement { render() { return html`${s.items.join()} tags: ${s.tags.map((t) => t)} theme: ${s.theme}`; } }
  X.define("x-app"); app.append(document.createElement("x-app"));
}
/*play
await sleep(900); say("page:", await text());
*/
