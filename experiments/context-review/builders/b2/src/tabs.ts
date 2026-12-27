import { store } from "jods";
import { JodsElement, ancestor } from "jods/element";
import { html } from "jods/html";

/** <x-tabs>: holds the name of its open tab. Its tabs and panels find it with ancestor(). */
export class Tabs extends JodsElement {
  static shadow = true;
  state = store({ open: "" });

  render() {
    return html`<div role="tablist"><slot name="tab"></slot></div><slot></slot>`;
  }
}

/** <x-tab name="...">: a click opens the panel with the same name. */
export class Tab extends JodsElement<typeof Tab.props> {
  static props = { name: "" };
  static shadow = true;
  static styles = `
    :host { display: inline-block; padding: 0.5em 1em; cursor: pointer; }
    :host([aria-selected="true"]) { font-weight: bold; border-bottom: 2px solid; }
  `;

  get state() {
    return ancestor(this, Tabs)!.state;
  }

  onconnect() {
    this.slot = "tab"; // in the tab row, also when it is added after the panels
    this.role = "tab";
    this.tabIndex = 0;
    this.state.open ||= this.name; // the first tab opens

    const { signal } = this;
    this.addEventListener("click", () => (this.state.open = this.name), { signal });
    this.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault(); // Space would scroll the page
      this.click();
    }, { signal });
  }

  render() {
    this.ariaSelected = String(this.state.open === this.name);
    return html`<slot></slot>`;
  }
}

/** <x-panel name="...">: visible while the tab with the same name is open. */
export class Panel extends JodsElement<typeof Panel.props> {
  static props = { name: "" };
  static shadow = true;
  static styles = `
    :host { display: block; padding: 1em; }
    :host([hidden]) { display: none; }
  `;

  onconnect() {
    this.role = "tabpanel";
  }

  render() {
    this.hidden = ancestor(this, Tabs)!.state.open !== this.name;
    return html`<slot></slot>`;
  }
}

Tabs.define("x-tabs"); // first: the others look for it as soon as they are defined
Tab.define("x-tab");
Panel.define("x-panel");
