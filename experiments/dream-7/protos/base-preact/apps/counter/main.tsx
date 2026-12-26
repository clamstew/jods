import { signal } from "@preact/signals";
import { render } from "preact";

const count = signal(0);

const Counter = () => (
  <>
    <button onClick={() => count.value--}>-</button>
    <b>{count}</b>
    <button onClick={() => count.value++}>+</button>
  </>
);
render(<Counter />, document.querySelector("#app")!);
