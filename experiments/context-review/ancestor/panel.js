import { ancestor, JodsElement } from "jods/element";
import { html } from "jods/html";
import { XTabs } from "./tabs.js";

class XPanel extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    return html`<div ?hidden=${ancestor(this, XTabs).tabs.active !== name}><slot></slot></div>`;
  }
}
XPanel.define("x-panel");
