/** @jsxImportSource atomico */
import { c, useState } from "atomico";

const MyCounter = c(() => {
  const [count, setCount] = useState(0);
  return (
    <host>
      <button onclick={() => setCount(count + 1)}>+</button>
      <b>{count}</b>
    </host>
  );
});
customElements.define("my-counter", MyCounter);
