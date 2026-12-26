// onrender() measures and writes a key that render() never reads
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ text: "hello", size: null });
class X extends JodsElement {
  render() { return html`<p>${s.text}</p>`; }
  onrender() { s.size = { width: this.offsetWidth, height: this.offsetHeight }; }
}
X.define("x-app"); app.append(document.createElement("x-app"));
