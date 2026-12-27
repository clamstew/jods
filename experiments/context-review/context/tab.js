import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { consume } from "jods/context";

class XTab extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    const tabs = consume(this, "tabs");
    return html`<button aria-selected=${String(tabs?.active === name)} @click=${() => { if (tabs) tabs.active = name; }}><slot></slot></button>`;
  }
}
XTab.define("x-tab");
