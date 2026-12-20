/**
 * Compile-time + runtime checks that a single ComputedValue definition is
 * shared across package entry points, and that computed() assigns onto typed
 * stores without `as any`.
 */
import { describe, it, expect } from "vitest";
import { store } from "../../core";
import { computed } from "../../computed";
import type {
  ComputedValue as CVFromTypes,
  UnwrapComputedValue as UnwrapFromTypes,
} from "../../types";
import type {
  ComputedValue as CVFromIndex,
  UnwrapComputedValue as UnwrapFromIndex,
} from "../../index";
import type {
  ComputedValue as CVFromReact,
  UnwrapComputedValue as UnwrapFromReact,
} from "../../react-integration";
import type {
  ComputedValue as CVFromPreact,
  UnwrapComputedValue as UnwrapFromPreact,
} from "../../preact-integration";

/** Compile-error if `From` is not assignable to `To`. */
function assertAssignable<To>(_value: To): void {}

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
      doubled?: CVFromTypes<number>;
    }
    const s = store<State>({ count: 1 });
    s.doubled = computed(() => s.count * 2);
    expect(s.doubled).toBe(2);
  });

  it("exposes one ComputedValue / UnwrapComputedValue across entry points", () => {
    // If src/types/index.ts stopped re-exporting the core ComputedValue, or an
    // entry grew a divergent alias, these assignability checks fail type-check.
    const fromTypes = computed(() => 1) as CVFromTypes<number>;
    const fromIndex = computed(() => 1) as CVFromIndex<number>;
    const fromReact = computed(() => 1) as CVFromReact<number>;
    const fromPreact = computed(() => 1) as CVFromPreact<number>;

    assertAssignable<CVFromIndex<number>>(fromTypes);
    assertAssignable<CVFromTypes<number>>(fromIndex);
    assertAssignable<CVFromReact<number>>(fromTypes);
    assertAssignable<CVFromTypes<number>>(fromReact);
    assertAssignable<CVFromPreact<number>>(fromTypes);
    assertAssignable<CVFromTypes<number>>(fromPreact);
    assertAssignable<CVFromReact<number>>(fromIndex);
    assertAssignable<CVFromPreact<number>>(fromReact);

    type UTypes = UnwrapFromTypes<CVFromTypes<string>>;
    type UIndex = UnwrapFromIndex<CVFromIndex<string>>;
    type UReact = UnwrapFromReact<CVFromReact<string>>;
    type UPreact = UnwrapFromPreact<CVFromPreact<string>>;

    const uTypes = "ok" as UTypes;
    const uIndex = "ok" as UIndex;
    const uReact = "ok" as UReact;
    const uPreact = "ok" as UPreact;
    assertAssignable<string>(uTypes);
    assertAssignable<string>(uIndex);
    assertAssignable<string>(uReact);
    assertAssignable<string>(uPreact);
    assertAssignable<UIndex>(uTypes);
    assertAssignable<UTypes>(uIndex);
    assertAssignable<UReact>(uTypes);
    assertAssignable<UPreact>(uReact);

    expect(typeof fromTypes).toBe("function");
    expect(uPreact).toBe("ok");
  });
});
