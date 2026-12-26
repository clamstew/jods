import { html, show } from "plain";

let count = 0;

const app = () => html`
  <button @click=${() => count--}>-</button>
  <b>${count}</b>
  <button @click=${() => count++}>+</button>
`;

show("#app", app);
