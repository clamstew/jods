// onconnect() waits for something, and the element is gone when it goes on
import { JodsElement } from "jods/element";
let heard = 0;
class X extends JodsElement {
  async onconnect() { await new Promise((r) => setTimeout(r, 10)); addEventListener("resize", () => heard++, { signal: this.signal }); }
}
X.define("x-app");
for (let i = 0; i < 5; i++) { const x = document.createElement("x-app"); app.append(x); x.remove(); }
setTimeout(() => { dispatchEvent(new Event("resize")); console.log("elements that are gone and still listen:", heard); }, 40);
