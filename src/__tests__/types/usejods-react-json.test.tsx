/**
 * @vitest-environment jsdom
 *
 * useJods() from jods/react returns the type of the store, so json() of it has the right type.
 * `pnpm type-check` fails if it has another one.
 */
/// <reference types="react/jsx-runtime" />
import { describe, expect, it } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import * as React from "react";
import { store } from "../../react-integration";
import { useJods } from "../../react-integration";
import { flush, json } from "../../index";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

type Counter = { count: number; label: string };

describe("useJods React json() types", () => {
  it("lets json(state) type-check and run", () => {
    const counter = store<Counter>({ count: 1, label: "n" });

    function Probe() {
      const state = useJods(counter);
      const snap = json(state);
      type _Count = Expect<Equal<typeof snap.count, number>>;
      type _Label = Expect<Equal<typeof snap.label, string>>;
      const selected: number = useJods(counter, (s) => s.count);
      const plain: Counter = useJods(counter);
      const rec: Record<string, unknown> = { ...plain };
      type _PlainKeys = Expect<Equal<keyof typeof plain, keyof Counter>>;
      void (0 as unknown as _Count);
      void (0 as unknown as _Label);
      void (0 as unknown as _PlainKeys);
      void selected;
      void rec;
      return <span data-testid="count">{snap.count}</span>;
    }

    render(<Probe />);
    flush();
    expect(screen.getByTestId("count").textContent).toBe("1");
    cleanup();
  });
});
