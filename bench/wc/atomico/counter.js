import { c, useProp, h } from "atomico";

function Counter() {
  const [count, setCount] = useProp("count");
  return h(
    "host",
    null,
    h("button", { onclick: () => setCount(count + 1) }, "+"),
    h("b", null, count),
  );
}

Counter.props = {
  count: { type: Number, value: 0 },
};

customElements.define("my-counter", c(Counter));
