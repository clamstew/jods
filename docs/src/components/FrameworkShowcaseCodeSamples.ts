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

const route = (entry: string) => `// counter.js
import { defineStore } from "${entry}";
import { j } from "jods/zod";

export const counter = defineStore({
  name: "counter",
  schema: j.object({ count: j.number() }),
  defaults: { count: 0 },
});

// counter.server.js, loaded in the root route
import { defineStore } from "${entry}";
import { counter } from "./counter";
import { addOne, readCount } from "./db.server";

export const counterServer = defineStore({
  ...counter,
  loader: async ({ request }) => ({
    count: await readCount(request),
  }),
  handlers: {
    add: async ({ request }) => ({
      count: await addOne(request),
    }),
  },
});

// routes/counter.jsx
import { useJods } from "${entry}";
import { counter } from "../counter";
import { counterServer } from "../counter.server";

export const action = counterServer.action;

export default function CounterPage() {
  const { stores, actions } = useJods(counter, "add");
  return (
    <actions.add.Form>
      <button>{stores.count}</button>
    </actions.add.Form>
  );
}`;

export const samples = {
  react: { file: "counter-store.js, counter.jsx", code: hook("jods/react") },
  preact: { file: "counter-store.js, counter.jsx", code: hook("jods/preact") },
  remix: { file: "app/counter.js, app/counter.server.js, app/routes/counter.jsx", code: route("jods/remix") },
  reactRouter: { file: "app/counter.js, app/counter.server.js, app/routes/counter.jsx", code: route("jods/react-router") },
};

export const oneByOne = `import "./my-counter.js";

export function Sidebar() {
  return (
    <aside>
      <my-counter></my-counter>
    </aside>
  );
}`;
