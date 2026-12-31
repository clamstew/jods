/** @vitest-environment jsdom */
import { expect, it } from "vitest";
import { store } from "../../index";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
it("hot reload (React Fast Refresh): the component follows the store before and after, once", async () => {
  const runtime = (await import("/tmp/claude-0/s/136392346579/scratchpad/seven/night18/w5/rc/node_modules/react-refresh/runtime.js" as any)).default;
  runtime.injectIntoGlobalHook(window);
  const React = (await import("react")).default, { act, useState } = await import("react"); const { createRoot } = await import("react-dom/client"); const { useJods } = await import("../../frameworks/react/useJods");
  const s1 = store({ n: 1, m: 10 }), s2 = store({ n: 100, m: 1000 }); let draws = 0;
  const box = document.body.appendChild(document.createElement("div")); const root = createRoot(box);
  const sign = (type: any, key: string, reset = false) => { const f = runtime.createSignatureFunctionForTransform(); f(); f(type, key, reset, () => []); return type; };
  const v1 = sign(function C() { draws++; const [k, set] = useState(0); return <b onClick={() => set(k + 1)}>{k}:{useJods(s1).n}</b>; }, "useState useJods"); runtime.register(v1, "C");
  await act(async () => root.render(React.createElement(v1))); await act(async () => (box.firstChild as HTMLElement).click()); await act(async () => { s1.n = 2; }); expect(box.textContent).toBe("1:2");
  const v2 = sign(function C() { draws++; const [k, set] = useState(0); return <b onClick={() => set(k + 1)}>{k}:{useJods(s1).m}</b>; }, "useState useJods"); runtime.register(v2, "C");
  await act(async () => runtime.performReactRefresh()); expect(box.textContent).toBe("1:10"); await act(async () => { s1.m = 11; }); expect(box.textContent).toBe("1:11"); draws = 0; await act(async () => { s1.n = 3; }); expect(draws).toBe(0);
  const v3 = sign(function C() { draws++; const [k, set] = useState(0); return <b onClick={() => set(k + 1)}>{k}:{useJods(s2).m}</b>; }, "useState useJods"); runtime.register(v3, "C"); // the file of the store was changed too: another store
  await act(async () => runtime.performReactRefresh()); expect(box.textContent).toBe("1:1000"); await act(async () => { s2.m = 1001; }); expect(box.textContent).toBe("1:1001"); draws = 0; await act(async () => { s1.m = 3; }); expect(draws).toBe(0); await act(async () => { s2.m = 1002; }); expect([draws, box.textContent]).toEqual([1, "1:1002"]);
  const v4 = sign(function C() { draws++; return <b>{useJods(s2).m}!</b>; }, "useJods"); runtime.register(v4, "C"); // other hooks: it starts again
  await act(async () => runtime.performReactRefresh()); expect(box.textContent).toBe("1002!"); await act(async () => { s2.m = 5; }); expect(box.textContent).toBe("5!"); expect((s2 as any)[Symbol.for("jods.n")].s.e.size).toBe(1); expect((s1 as any)[Symbol.for("jods.n")].s.e.size).toBe(0);
  await act(async () => root.unmount()); expect((s2 as any)[Symbol.for("jods.n")].s.e.size).toBe(0);
});
