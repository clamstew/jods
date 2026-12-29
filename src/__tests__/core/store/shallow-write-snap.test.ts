import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { json } from "../../../json";
import { follow } from "../../helpers/follow";
import { flush } from "../../../index";

/**
 * Regression tests for #88: shallow writes must not require eager getState
 * snapshots, while preserving (state, previousState) semantics for readers.
 */
describe("shallow write snapshots (#88)", () => {
  it("delivers correct previousState from the last notified snapshot (no pre-write getState)", () => {
    const s = store({ count: 0, name: "a" });
    const seen: Array<{ state: unknown; prev: unknown }> = [];

    follow(s, (state, prev) => {
      seen.push({
        state: { ...state },
        prev: { ...prev },
      });
    });
    seen.length = 0;

    s.count = 1;
    flush();
    expect(seen).toHaveLength(1);
    expect(seen[0].state).toEqual({ count: 1, name: "a" });
    expect(seen[0].prev).toEqual({ count: 0, name: "a" });

    s.count = 2;
    flush();
    expect(seen).toHaveLength(2);
    expect(seen[1].state).toEqual({ count: 2, name: "a" });
    expect(seen[1].prev).toEqual({ count: 1, name: "a" });
  });

  it("keeps previousState stable if a subscriber retains the reference", () => {
    const s = store({ count: 0, label: "x" });
    let heldPrev: { count: number; label: string } | undefined;

    follow(s, (state, prev) => {
      if (heldPrev === undefined && state.count === 1) {
        heldPrev = prev as { count: number; label: string };
      }
    });

    s.count = 1;
    flush();
    expect(heldPrev).toEqual({ count: 0, label: "x" });

    s.count = 2;
    // Retained previous from wave 1 must not be mutated by later writes.
    flush();
    expect(heldPrev).toEqual({ count: 0, label: "x" });
  });

  it("advances previousState across writes with zero subscribers", () => {
    const s = store({ count: 0, name: "a" });

    s.count = 5;
    s.name = "z";

    const sub = vi.fn();
    follow(s, sub);

    // Initial subscribe call: previous should reflect writes that happened
    // with nobody listening (pb kept up to date via COW).
    expect(sub).toHaveBeenCalledWith(
      { count: 5, name: "z" },
      { count: 5, name: "z" }
    );
  });

  it("still notifies dep-tracked subscribers once per write", () => {
    const s = store({ count: 0, name: "a" });
    const sub = vi.fn(
      (state: { count: number; name: string }, _prev?: unknown) => {
        void state.count;
      }
    );
    follow(s, sub);
    sub.mockClear();

    s.count = 1;
    flush();
    expect(sub).toHaveBeenCalledTimes(1);
    expect(sub.mock.calls[0][0]).toEqual({ count: 1, name: "a" });
    expect(sub.mock.calls[0][1]).toEqual({ count: 0, name: "a" });
  });

  it("preserves json() structural sharing after shallow writes", () => {
    const s = store({
      count: 0,
      flags: { active: true },
      items: [{ id: 1 }],
    });

    const a = json(s);
    s.count = 1;
    const b = json(s);

    expect(b.count).toBe(1);
    expect(b.flags).toBe(a.flags);
    expect(b.items).toBe(a.items);
  });

  it("notifies once when the store also has computed keys", () => {
    const s = store<{ count: number; double?: number }>({ count: 1 });
    s.double = computed(function (this: { count: number }) {
      return this.count * 2;
    }) as any;
    const sub = vi.fn();
    follow(s, sub);
    sub.mockClear();

    s.count = 3;
    flush();
    expect(sub).toHaveBeenCalledTimes(1);
    expect(sub.mock.calls[0][0].count).toBe(3);
    expect(sub.mock.calls[0][1]).toMatchObject({ count: 1 });
    expect(s.double).toBe(6);
  });
});
