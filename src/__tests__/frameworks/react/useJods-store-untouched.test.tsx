import React from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { json, onUpdate, store, flush } from "../../../index";
import { useJods } from "../../../frameworks/react/useJods";

afterEach(cleanup);

it("useJods adds nothing to the store and does not notify", () => {
  const s = store({ count: 1 });
  const seen = vi.fn();
  onUpdate(s, seen);
  seen.mockClear();
  const View = () => <p>{useJods(s).count}</p>;
  const { container } = render(<View />);
  flush();
  expect(json(s)).toEqual({ count: 1 });
  expect(Object.keys(s)).toEqual(["count"]);
  expect(seen).not.toHaveBeenCalled();
  act(() => void s.count++);
  flush();
  expect(container.textContent).toBe("2");
});
