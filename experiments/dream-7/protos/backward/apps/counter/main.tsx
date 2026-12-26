import { mount, state } from "back";

const counter = state({ count: 0 });

mount("#app", () => (
  <>
    <button onClick={() => counter.count--}>-</button>
    <b>{counter.count}</b>
    <button onClick={() => counter.count++}>+</button>
  </>
));
