import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

export class XTabs extends JodsElement {
  static shadow = true;
  tabs = store({ active: "" });
  onconnect() {
    this.tabs.active ||= this.querySelector("x-tab").getAttribute("name");
  }
  render() {
    return html`<slot></slot>`;
  }
}
XTabs.define("x-tabs");
