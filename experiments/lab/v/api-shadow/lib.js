import { store, html, wake } from "../api-wake/lib.js";
/** An element whose first HTML came with the page, in a shadow root. Its state is in <script type="application/json" id=...>. */
export const element = (name, draw) => customElements.define(name, class extends HTMLElement {
  connectedCallback() {
    if (this.state) return;
    const json = document.getElementById(this.getAttribute("state")), internals = this.attachInternals();
    this.state = store(json ? JSON.parse(json.textContent) : {});
    const root = internals.shadowRoot || this.attachShadow({ mode: "open" });
    root.firstChild || root.append(document.createComment("["), document.createComment("]"));
    wake(root, () => draw(this.state));
  }
});
export { store, html };
