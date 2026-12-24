/** my-counter.js as shown on the page. tests/home-sections.spec.ts checks that both are the same. */
export const example = `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class MyCounter extends JodsElement {
  render() {
    return html\`
      <button @click=\${() => counter.count++}>
        +
      </button>
      <b>\${counter.count}</b>
    \`;
  }
}
MyCounter.define("my-counter");`;
