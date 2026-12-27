import { ancestor, JodsElement } from "jods/element";
import { html } from "jods/html";
import { XTabs } from "./tabs.js";

class XTab extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    const { tabs } = ancestor(this, XTabs);
    return html`<button aria-selected=${String(tabs.active === name)} @click=${() => (tabs.active = name)}><slot></slot></button>`;
  }
}
XTab.define("x-tab");
