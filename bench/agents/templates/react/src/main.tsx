import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";

function App() {
  const [title] = useState("Hello");
  return <h1>{title}</h1>;
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
