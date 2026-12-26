/**
 * Opt-in subtree store sharing with `jods/context`.
 *
 * Two `<x-tabs>` widgets on one page keep separate stores. Children find
 * the nearest provider with `consume`, including across Shadow DOM.
 */
import { store } from "../src";
import { JodsElement } from "../src/element";
import { html } from "../src/html";
import { provide, consume } from "../src/context";

const TABS = "tabs";

type Tabs = { active: string };

class XTabs extends JodsElement {
  static shadow = true;
  tabs = store<Tabs>({ active: "a" });
  onconnect() {
    provide(this, TABS, this.tabs, { signal: this.signal });
  }
  render() {
    return html`<slot></slot>`;
  }
}

class XTab extends JodsElement {
  static props = { name: "" };
  declare name: string;
  render({ name }: XTab) {
    const tabs = consume<Tabs>(this, TABS);
    return html`<button
      @click=${() => {
        if (tabs) tabs.active = name;
      }}
    >
      ${name}${tabs?.active === name ? " (on)" : ""}
    </button>`;
  }
}

XTabs.define("x-tabs");
XTab.define("x-tab");
