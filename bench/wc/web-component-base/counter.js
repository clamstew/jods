import { WebComponent, html } from "web-component-base";

class MyCounter extends WebComponent {
  static props = {
    count: 0,
  };

  get template() {
    return html`
      <button onclick=${() => this.props.count++}>+</button>
      <b>${this.props.count}</b>
    `;
  }
}

customElements.define("my-counter", MyCounter);
