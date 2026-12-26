import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class CounterApp extends JodsElement {
  render() {
    return html`<button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>`;
  }
}
CounterApp.define("counter-app");
document.querySelector("#app")!.append(document.createElement("counter-app"));
