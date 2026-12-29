import { describe, expect, it, vi } from "vitest";
import { onUpdate, store } from "../../..";

describe("Symbol.dispose on unsubscribe", () => {
  it("calling the stop function still unsubscribes", () => {
    const s = store({ n: 0 });
    const fn = vi.fn();
    const stop = s.subscribe(() => fn());
    fn.mockClear();
    stop();
    s.n = 1;
    expect(fn).not.toHaveBeenCalled();
  });

  it("attaches Symbol.dispose when the engine provides it", () => {
    const s = store({ n: 0 });
    const stop: any = s.subscribe(() => {});
    if (!Symbol.dispose) {
      expect(stop[Symbol.dispose]).toBeUndefined();
      return;
    }
    expect(stop[Symbol.dispose]).toBe(stop);
  });

  it("using / [Symbol.dispose]() unsubscribes (double dispose is a no-op)", () => {
    if (!Symbol.dispose) return;
    const s = store({ n: 0 });
    const fn = vi.fn();
    const stop: any = s.subscribe(() => fn());
    fn.mockClear();
    stop[Symbol.dispose]();
    stop[Symbol.dispose]();
    stop();
    s.n = 1;
    expect(fn).not.toHaveBeenCalled();
  });

  it("onUpdate() shares the same dispose attachment via subscribe", () => {
    if (!Symbol.dispose) return;
    const s = store({ n: 0 });
    const stop: any = onUpdate(s, () => {});
    expect(stop[Symbol.dispose]).toBe(stop);
  });
});
