import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { provide } from "jods/context";

class XTabs extends JodsElement {
  static shadow = true;
  tabs = store({ active: "" });
  onconnect() {
    this.tabs.active ||= this.querySelector("x-tab").getAttribute("name");
    provide(this, "tabs", this.tabs, { signal: this.signal });
  }
  render() {
    return html`<slot></slot>`;
  }
}
XTabs.define("x-tabs");
