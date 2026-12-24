import { render } from "preact";
import { useState } from "preact/hooks";

function App() {
  const [title] = useState("Hello");
  return <h1>{title}</h1>;
}

render(<App />, document.querySelector("#app")!);
