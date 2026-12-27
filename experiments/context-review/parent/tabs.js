import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XTabs extends JodsElement {
  static shadow = true;
  state = store({ active: "" });
  render({ state }) {
    const parts = [...this.children];
    const active = state.active || parts[0].getAttribute("name");
    for (const part of parts) part.open = part.getAttribute("name") === active;
    return html`<slot
      @slotchange=${() => this.update()}
      @click=${event => { const tab = event.target.closest("x-tab"); if (tab?.parentElement === this) state.active = tab.name; }}
    ></slot>`;
  }
}
XTabs.define("x-tabs");
