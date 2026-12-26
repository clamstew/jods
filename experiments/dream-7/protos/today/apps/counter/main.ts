import { html, mount, store } from "jods/web";

const counter = store({ count: 0 });

mount(
  "#app",
  () => html`
    <button @click=${() => counter.count--}>-</button>
    <b>${counter.count}</b>
    <button @click=${() => counter.count++}>+</button>
  `
);
