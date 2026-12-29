import { define, html } from "hybrids";

function increase(host) {
  host.count += 1;
}

define({
  tag: "my-counter",
  count: 0,
  render: ({ count }) => html`<button onclick="${increase}">${count}</button>`,
});
