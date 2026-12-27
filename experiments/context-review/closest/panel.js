import { JodsElement } from "jods/element";
import { html } from "jods/html";
import "./tabs.js";

class XPanel extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    return html`<div ?hidden=${this.closest("x-tabs").tabs.active !== name}><slot></slot></div>`;
  }
}
XPanel.define("x-panel");
