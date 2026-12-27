/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from "vitest";
import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { store } from "../../..";
import { useJods } from "../../../frameworks/react/useJods";

function mount(ui: React.ReactElement) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => {
    root.render(ui);
  });
  return {
    el,
    unmount() {
      act(() => root.unmount());
      el.remove();
    },
  };
}

describe("useJods fine-grained on next core", () => {
  it("skips re-render when an unread key changes", async () => {
    const s = store({ a: 1, b: 2 });
    let renders = 0;
    function View() {
      renders++;
      const st = useJods(s);
      return <span>{st.a}</span>;
    }
    const { el, unmount } = mount(<View />);
    expect(el.textContent).toBe("1");
    const before = renders;
    await act(async () => {
      s.b = 99;
    });
    expect(renders).toBe(before);
    await act(async () => {
      s.a = 3;
    });
    expect(el.textContent).toBe("3");
    expect(renders).toBe(before + 1);
    unmount();
  });

  it("50 siblings / 100 updates to one key: only the active slice re-renders", async () => {
    const s = store({ n: 0, other: 0 });
    const counts = Array.from({ length: 50 }, () => 0);
    function Slice({ i }: { i: number }) {
      counts[i]++;
      const st = useJods(s);
      return <span>{i === 0 ? st.n : st.other}</span>;
    }
    const { unmount } = mount(
      <>
        {counts.map((_, i) => (
          <Slice key={i} i={i} />
        ))}
      </>
    );
    // reset after mount renders
    for (let i = 0; i < 50; i++) counts[i] = 0;
    for (let u = 0; u < 100; u++) {
      await act(async () => {
        s.n++;
      });
    }
    expect(counts[0]).toBe(100);
    const untouched = counts.slice(1).reduce((a, b) => a + b, 0);
    expect(untouched).toBe(0);
    unmount();
  });
});
