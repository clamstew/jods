import { store } from "jods";
import { ancestor, JodsElement } from "jods/element";
import { html } from "jods/html";

/** Holds the name of the open tab. Its tabs and panels read it, so they render again when it changes. */
export class XTabs extends JodsElement {
  static shadow = true;
  static styles = `
    :host { display: block }
    [role=tablist] { display: flex; gap: 4px; border-bottom: 1px solid #ccc }
  `;
  state = store({ open: "" });

  render() {
    return html`
      <div role="tablist"><slot name="tab"></slot></div>
      <slot></slot>
    `;
  }
}

const stateOf = (el: XTab | XPanel) => ancestor(el, XTabs)!.state;

export class XTab extends JodsElement<typeof XTab.props> {
  static shadow = true;
  static props = { name: "" };
  static styles = `
    :host { padding: 8px 12px; cursor: pointer }
    :host([aria-selected=true]) { font-weight: bold; box-shadow: inset 0 -2px }
  `;

  onconnect() {
    this.slot = "tab";
    this.role = "tab";
    this.tabIndex = 0;
    stateOf(this).open ||= this.name; // the first tab is open at the start

    this.addEventListener("click", () => stateOf(this).open = this.name, { signal: this.signal });
    this.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault(); // Space would scroll the page
      this.click();
    }, { signal: this.signal });
  }

  render() {
    this.setAttribute("aria-selected", String(stateOf(this).open === this.name));
    return html`<slot></slot>`;
  }
}

export class XPanel extends JodsElement<typeof XPanel.props> {
  static shadow = true;
  static props = { name: "" };
  static styles = `
    :host { display: block; padding: 12px }
    :host([hidden]) { display: none !important }
  `;

  render() {
    this.role = "tabpanel";
    this.hidden = stateOf(this).open !== this.name;
    return html`<slot></slot>`;
  }
}

// x-tabs first: tabs and panels look for it as soon as they are defined.
XTabs.define("x-tabs");
XTab.define("x-tab");
XPanel.define("x-panel");
