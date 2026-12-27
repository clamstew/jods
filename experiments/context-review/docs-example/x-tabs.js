// x-tabs.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { provide } from "jods/context";

const TABS = "tabs";

class XTabs extends JodsElement {
  static shadow = true;
  tabs = store({ active: "a" });
  onconnect() {
    provide(this, TABS, this.tabs, { signal: this.signal });
  }
  render() {
    return html`<slot></slot>`;
  }
}
XTabs.define("x-tabs");
