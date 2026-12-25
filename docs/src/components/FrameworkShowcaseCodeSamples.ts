const hook = (entry: string) => `// counter-store.js
import { store } from "jods";

export const counter = store({ count: 0 });

// counter.jsx
import { useJods } from "${entry}";
import { counter } from "./counter-store.js";

export function Counter() {
  const { count } = useJods(counter);
  return (
    <button onClick={() => counter.count++}>
      {count}
    </button>
  );
}`;

export const samples = {
  react: { file: "counter-store.js, counter.jsx", code: hook("jods/react") },
  preact: { file: "counter-store.js, counter.jsx", code: hook("jods/preact") },
};

export const oneByOne = `import "./my-counter.js";

export function Sidebar() {
  return (
    <aside>
      <my-counter></my-counter>
    </aside>
  );
}`;
