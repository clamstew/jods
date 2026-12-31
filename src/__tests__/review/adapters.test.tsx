// Review of 7.0: jods with React and Preact
import React, { act, startTransition, StrictMode, Suspense, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { store } from "../../index";
import { useJods } from "../../frameworks/react/useJods";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const roots: (() => void)[] = [];
afterEach(() => roots.splice(0).forEach((end) => end()));
async function show(ui: React.ReactElement) {
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  roots.push(() => (act(() => root.unmount()), el.remove()));
  await act(async () => root.render(ui));
  return el;
}
const never = new Promise<void>(() => {});
function Wait({ on }: { on: boolean }): null {
  if (on) throw never;
  return null;
}

describe("React", () => {
  it("another store in a transition that does not end: the page still follows the first one", async () => {
    const a = store({ n: 1 }), b = store({ n: 100 });
    let go!: (to: "a" | "b") => void;
    const View = ({ s }: { s: typeof a }) => <span>{useJods(s).n}</span>;
    function App() {
      const [which, set] = useState<"a" | "b">("a");
      go = set;
      return (
        <>
          <View s={which === "a" ? a : b} />
          <Suspense fallback="wait"><Wait on={which === "b"} /></Suspense>
        </>
      );
    }
    const el = await show(<App />);
    await act(async () => { a.n = 2; });
    expect(el.textContent).toBe("2");
    await act(async () => startTransition(() => go("b"))); // it waits, so the page stays at a
    expect(el.textContent).toBe("2");
    await act(async () => { a.n = 3; });
    expect(el.textContent).toBe("3");
    await act(async () => { a.n = 4; });
    expect(el.textContent).toBe("4");
    await act(async () => go("a")); // back
    await act(async () => { a.n = 5; });
    expect(el.textContent).toBe("5");
  });

  describe.each([["without a selector", (nav: any) => useJods<{ page: number }>(nav).page], ["with a selector", (nav: any) => useJods<{ page: number }, number>(nav, (s) => s.page)]] as const)("a drawing has to wait (Suspense), %s", (_, page) => {
    async function start() {
      const nav = store({ page: 1 });
      const View = () => {
        const p = page(nav);
        return <><Wait on={p === 2} /><b>page {p}</b></>;
      };
      const el = await show(<Suspense fallback={<i>wait</i>}><View /></Suspense>);
      expect(el.textContent).toBe("page 1");
      await act(async () => { nav.page = 2; });
      expect(el.querySelector("i")).not.toBe(null);
      return { nav, el };
    }
    it("and then a change to something that is there: it is shown", async () => {
      const { nav, el } = await start();
      await act(async () => { nav.page = 3; });
      expect(el.querySelector("i")).toBe(null);
      expect(el.textContent).toBe("page 3");
    });
    it("and then a change back", async () => {
      const { nav, el } = await start();
      await act(async () => { nav.page = 1; });
      expect(el.querySelector("i")).toBe(null);
      expect(el.textContent).toBe("page 1");
    });
  });
});
void StrictMode;
