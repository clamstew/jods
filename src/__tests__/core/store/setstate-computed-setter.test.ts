import { expect, it, vi } from "vitest";
import { computed, store } from "../../..";

it("setState() says nothing about a computed value that can be set", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const total = Object.assign(computed(() => 1), { set() {} });
  const s = store({ a: 1, total, fixed: computed(() => 2) }) as any;
  s.setState({ a: 2, total: 5 });
  expect(warn).not.toHaveBeenCalled();
  s.setState({ fixed: 5 });
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});
