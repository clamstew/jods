import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { consume } from "jods/context";

class XPanel extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    return html`<div ?hidden=${consume(this, "tabs")?.active !== name}><slot></slot></div>`;
  }
}
XPanel.define("x-panel");
