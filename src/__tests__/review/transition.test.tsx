// A drawing that React does in pieces (#707): what is written between the pieces must not get lost
import React, { startTransition, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { useJods } from "../../frameworks/react/useJods";
import { store } from "../../index";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
function Slow(): null {
  for (const end = performance.now() + 3; performance.now() < end; );
  return null;
}

it("a key that is read for the first time in a transition, and written before React is done", async () => {
  const before = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
  const s = store({ a: "a", b: "old" }), seen: string[] = [];
  let more!: (on: boolean) => void;
  function View({ on }: { on: boolean }) {
    const now = useJods(s), text = on ? now.b : now.a;
    seen.push(text);
    return <b>{text}</b>;
  }
  function App() {
    const [on, set] = useState(false);
    more = set;
    return <><View on={on} />{on && Array.from({ length: 40 }, (_, i) => <Slow key={i} />)}</>;
  }
  const el = document.body.appendChild(document.createElement("div")), root = createRoot(el);
  root.render(<App />);
  await wait(30);
  expect(el.textContent).toBe("a");
  startTransition(() => more(true));
  while (seen.at(-1) !== "old") await wait(1);
  const waits = el.textContent;
  s.b = "new"; // React has drawn <View>, and is busy with the rest
  await wait(300);
  expect([waits, el.textContent]).toEqual(["a", "new"]);
  root.unmount();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = before;
});
