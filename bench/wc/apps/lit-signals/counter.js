import { LitElement, html } from "lit";
import { SignalWatcher, signal } from "@lit-labs/signals";

const count = signal(0);

class MyCounter extends SignalWatcher(LitElement) {
  render() {
    return html`<button @click=${() => count.set(count.get() + 1)}>${count.get()}</button>`;
  }
}
customElements.define("my-counter", MyCounter);
