// x-tab.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { consume } from "jods/context"; import "./x-tabs.js";

const TABS = "tabs";

class XTab extends JodsElement {
  static props = { name: "" };
  render({ name }) {
    const tabs = consume(this, TABS);
    return html`<button @click=${() => { if (tabs) tabs.active = name; }}>
      ${name}${tabs?.active === name ? " (on)" : ""}
    </button>`;
  }
}
XTab.define("x-tab");
