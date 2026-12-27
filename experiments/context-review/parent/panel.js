import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XPanel extends JodsElement {
  static shadow = true;
  static props = { name: "", open: false };
  render({ open }) {
    return html`<div ?hidden=${!open}><slot></slot></div>`;
  }
}
XPanel.define("x-panel");
