import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { open } from "./tabs.js";

class XPanel extends JodsElement {
  static shadow = true;
  static props = { group: "", name: "" };
  render({ group, name }) {
    return html`<div ?hidden=${open[group] !== name}><slot></slot></div>`;
  }
}
XPanel.define("x-panel");
