import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class MyCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count++}>
        +
      </button>
      <b>${counter.count}</b>
    `;
  }
}
MyCounter.define("my-counter");
