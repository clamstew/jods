import { LitElement, html } from "lit";

class MyCounter extends LitElement {
  static properties = {
    count: { state: true },
  };

  constructor() {
    super();
    this.count = 0;
  }

  render() {
    return html`
      <button @click=${() => this.count++}>+</button>
      <b>${this.count}</b>
    `;
  }
}

customElements.define("my-counter", MyCounter);
