import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XTabs extends JodsElement {
  static shadow = true;
  state = store({ active: "" });
  render({ state }) {
    const panels = [...this.children];
    const active = state.active || panels[0].id;
    for (const panel of panels) panel.hidden = panel.id !== active;
    return html`
      ${panels.map(({ id, title }) => html`<button aria-selected=${String(id === active)} @click=${() => (state.active = id)}>${title}</button>`)}
      <slot @slotchange=${() => this.update()}></slot>
    `;
  }
}
XTabs.define("x-tabs");
