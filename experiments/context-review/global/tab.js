import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { open } from "./tabs.js";

class XTab extends JodsElement {
  static shadow = true;
  static props = { group: "", name: "" };
  onconnect() {
    open[this.group] ??= this.name;
  }
  render({ group, name }) {
    return html`<button aria-selected=${String(open[group] === name)} @click=${() => (open[group] = name)}><slot></slot></button>`;
  }
}
XTab.define("x-tab");
