/**
 * @vitest-environment jsdom
 *
 * useJods() from jods/preact returns the store, so getState() type-checks.
 * `pnpm type-check` fails if that method is missing.
 */
import { describe, expect, it } from "vitest";
import { h, render } from "preact";
import { cleanup } from "@testing-library/preact";
import { store } from "../../preact-integration";
import { useJods } from "../../preact-integration";
import { flush, json } from "../../index";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

type Counter = { count: number; label: string };

describe("useJods Preact getState types", () => {
  it("lets state.getState() type-check and run", () => {
    const counter = store<Counter>({ count: 1, label: "n" });

    function Probe() {
      const state = useJods(counter);
      type _GetState = Expect<Equal<typeof state.getState, typeof counter.getState>>;
      type _Subscribe = Expect<Equal<typeof state.subscribe, typeof counter.subscribe>>;
      const snap = json(state);
      type _Count = Expect<Equal<typeof snap.count, number>>;
      type _Label = Expect<Equal<typeof snap.label, string>>;
      const plain: Counter = useJods(counter);
      const rec: Record<string, unknown> = { ...plain };
      type _PlainKeys = Expect<Equal<keyof typeof plain, keyof Counter>>;
      void (0 as unknown as _GetState);
      void (0 as unknown as _Subscribe);
      void (0 as unknown as _Count);
      void (0 as unknown as _Label);
      void (0 as unknown as _PlainKeys);
      void rec;
      return h("span", { "data-testid": "count" }, snap.count);
    }

    const el = document.createElement("div");
    document.body.appendChild(el);
    render(h(Probe, null), el);
    flush();
    expect(el.textContent).toBe("1");
    cleanup();
    el.remove();
  });
});
