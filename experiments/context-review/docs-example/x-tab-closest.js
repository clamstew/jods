// x-tab.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";


const TABS = "tabs";

class XTab extends JodsElement {
  static props = { name: "" };
  render({ name }) {
    const tabs = this.closest("x-tabs")?.tabs;
    return html`<button @click=${() => { if (tabs) tabs.active = name; }}>
      ${name}${tabs?.active === name ? " (on)" : ""}
    </button>`;
  }
}
XTab.define("x-tab");
