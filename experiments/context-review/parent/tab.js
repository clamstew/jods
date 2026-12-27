import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XTab extends JodsElement {
  static shadow = true;
  static props = { name: "", open: false };
  render({ open }) {
    return html`<button aria-selected=${String(open)}><slot></slot></button>`;
  }
}
XTab.define("x-tab");
