import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html";
const known = new Set(["store", "stores", "root"]);
/** Plain fields of the class are state: they move into a store when the element is first connected. */
class Component extends JodsElement {
  connectedCallback() {
    if (!this.state) {
      const first = {};
      for (const key of Object.keys(this)) if (key[0] !== "_" && !known.has(key) && typeof this[key] !== "function") first[key] = this[key];
      const state = store(first);
      Object.defineProperty(this, "state", { value: state });
      for (const key in first) Object.defineProperty(this, key, { get: () => state[key], set: (value) => { state[key] = value; } });
    }
    super.connectedCallback();
  }
}
export { Component, html };
