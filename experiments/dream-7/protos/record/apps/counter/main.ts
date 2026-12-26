import { draw, html, state } from "record";

const counter = state({ count: 0 });

draw(() => html`
  <button @click=${() => counter.count--}>-</button>
  <b>${counter.count}</b>
  <button @click=${() => counter.count++}>+</button>
`);
