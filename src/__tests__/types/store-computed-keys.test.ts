/**
 * Compile-time check: computed() keys on store(...) infer as required
 * readable properties of the computed return type.
 */
import { describe, it, expect } from "vitest";
import { store } from "../../core";
import { computed } from "../../computed";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

describe("store computed key types", () => {
  it("infers computed() initial-state keys as required return types", () => {
    const s = store({
      count: 0,
      doubled: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
      label: computed(() => "n"),
    });

    type _Count = Expect<Equal<typeof s.count, number>>;
    type _Doubled = Expect<Equal<typeof s.doubled, number>>;
    type _Label = Expect<Equal<typeof s.label, string>>;

    const doubled: number = s.doubled;
    const label: string = s.label;
    const doubledFixed: string = s.doubled.toFixed(0);
    s.count = 3;
    expect(s.doubled).toBe(6);
    expect(doubled).toBe(0);
    expect(label).toBe("n");
    expect(doubledFixed).toBe("0");
    void (0 as unknown as _Count);
    void (0 as unknown as _Doubled);
    void (0 as unknown as _Label);
  });

  it("still accepts later computed() assignment onto optional result-typed keys", () => {
    interface State {
      count: number;
      doubled?: number;
    }
    const s = store<State>({ count: 1 });
    s.doubled = computed(() => s.count * 2);
    const n: number | undefined = s.doubled;
    expect(n).toBe(2);
  });
});
