const hook = (entry: string) => `import { store } from "jods";
import { useJods } from "${entry}";

const counter = store({ count: 0 });

export function Counter() {
  const { count } = useJods(counter);
  return (
    <button onClick={() => counter.count++}>
      {count}
    </button>
  );
}`;

const route = (entry: string) => `import { defineStore, useJods, withJods } from "${entry}";
import { j } from "jods/zod";
import { readCount, saveCount } from "../database";

const counter = defineStore({
  name: "counter",
  schema: j.object({ count: j.number() }),
  defaults: { count: 0 },
  loader: async ({ request }) => ({ count: await readCount(request) }),
  handlers: {
    async add({ current, request }) {
      const next = { count: current.count + 1 };
      await saveCount(request, next.count);
      return next;
    },
  },
});
export const loader = withJods([counter]);
export const action = counter.action;

export default function CounterPage() {
  const { stores, actions } = useJods(counter, "add");
  return (
    <actions.add.Form>
      <button>{stores.count}</button>
    </actions.add.Form>
  );
}`;

export const samples = {
  react: { file: "counter.jsx", code: hook("jods/react") },
  preact: { file: "counter.jsx", code: hook("jods/preact") },
  remix: { file: "app/routes/counter.jsx", code: route("jods/remix") },
  reactRouter: { file: "app/routes/counter.jsx", code: route("jods/react-router") },
};

export const oneByOne = `import "./my-counter.js";
import { Counter } from "./counter.jsx";

export function Sidebar() {
  return (
    <aside>
      <Counter />
      <my-counter></my-counter>
    </aside>
  );
}`;
