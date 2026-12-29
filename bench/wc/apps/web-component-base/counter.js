import { WebComponent, html } from "web-component-base";

class MyCounter extends WebComponent {
  static props = { count: 0 };

  get template() {
    return html`<button onClick=${() => ++this.props.count}>${this.props.count}</button>`;
  }
}
customElements.define("my-counter", MyCounter);
