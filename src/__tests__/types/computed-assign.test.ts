/**
 * Compile-time + runtime checks that computed() assigns onto typed stores
 * without `as any`, and that a single ComputedValue definition is used.
 */
import { describe, it, expect } from "vitest";
import { store, computed } from "../../core";
import type { ComputedValue } from "../../core/computed-value";

describe("computed assignability on typed stores", () => {
  it("assigns computed onto a property typed as the result type", () => {
    interface State {
      count: number;
      doubled?: number;
    }
    const s = store<State>({ count: 1 });
    // No `as any` — ComputedValue<number> is assignable to number.
    s.doubled = computed(() => s.count * 2);
    expect(s.doubled).toBe(2);
    s.count = 3;
    expect(s.doubled).toBe(6);
  });

  it("accepts computed in the initial state object", () => {
    interface State {
      count: number;
      doubled: number;
    }
    const s = store<State>({
      count: 2,
      doubled: computed(function (this: State) {
        return this.count * 2;
      }),
    });
    expect(s.doubled).toBe(4);
    s.count = 5;
    expect(s.doubled).toBe(10);
  });

  it("still supports ComputedValue-branded property types", () => {
    interface State {
      count: number;
      doubled?: ComputedValue<number>;
    }
    const s = store<State>({ count: 1 });
    s.doubled = computed(() => s.count * 2);
    expect(s.doubled).toBe(2);
  });
});
