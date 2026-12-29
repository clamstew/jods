import { c, useState } from "atomico";

const MyCounter = c(() => {
  const [count, setCount] = useState(0);
  return (
    <host>
      <button onclick={() => setCount(count + 1)}>{count}</button>
    </host>
  );
});
customElements.define("my-counter", MyCounter);
