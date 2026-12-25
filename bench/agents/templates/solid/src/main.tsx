import { render } from "@solidjs/web";
import { createSignal } from "solid-js";

function App() {
  const [title] = createSignal("Hello");
  return <h1>{title()}</h1>;
}

render(() => <App />, document.querySelector("#app")!);
