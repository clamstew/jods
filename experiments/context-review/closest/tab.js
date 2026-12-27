import { JodsElement } from "jods/element";
import { html } from "jods/html";
import "./tabs.js";

class XTab extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    const { tabs } = this.closest("x-tabs");
    return html`<button aria-selected=${String(tabs.active === name)} @click=${() => (tabs.active = name)}><slot></slot></button>`;
  }
}
XTab.define("x-tab");
