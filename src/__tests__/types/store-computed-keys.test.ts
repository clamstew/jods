/**
 * Compile-time check: computed() keys on store(...) infer as required
 * readable properties of the computed return type.
 */
import { describe, it, expect } from "vitest";
import { store } from "../../core";
import type { Store, StoreState } from "../../core/store";
import { computed } from "../../computed";
import { json } from "../../json";
import { diff } from "../../diff";
import { history } from "../../history";
import { assign } from "../../core/store/engine";
import { follow } from "../helpers/follow";
import { flush, onUpdate } from "../../index";

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

function take<T extends StoreState>(x: T & Store<T>): T & Store<T> {
  return x;
}

function takeAny<T>(
  x: T & Store<T & StoreState>
): T & Store<T & StoreState> {
  return x;
}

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

  it("rejects writes to computed() keys and keeps mutable keys writable", () => {
    const s = store({
      count: 0,
      doubled: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });

    if (false) {
      // @ts-expect-error gone in 5.0: write the keys, or batch()
      s.setState({ count: 2 });
      // @ts-expect-error gone in 5.0: read from the store
      onUpdate(s, (state: any) => void state.count);
    }
    s.count = 1;
    if (false) {
      // @ts-expect-error computed() keys are read-only
      s.doubled = 5;
    }
    const n: number = s.doubled;
    s.count = 2;
    const snapshot = json(s);
    const jsonCount: number = json(s).count;
    const jsonDoubled: number = json(s).doubled;
    diff(s, { count: 2, doubled: 4 });
    const stop = follow(s, (state) => {
      const next: number = state.doubled;
      void next;
    });
    const unsub = follow(s, (state) => {
      const next: number = state.count;
      void next;
    });
    const tracked = history(s);
    flush();
    expect(s.count).toBe(2);
    expect(n).toBe(2);
    expect(snapshot.count).toBe(2);
    expect(jsonCount).toBe(2);
    expect(jsonDoubled).toBe(4);
    stop();
    unsub();
    flush();
    expect(tracked.currentIndex).toBeGreaterThanOrEqual(0);
  });

  it("accepts stores with computed() keys in T & Store<T> helpers", () => {
    const s = store({
      count: 0,
      doubled: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });

    const taken = take(s);
    const takenAny = takeAny(s);
    assign(taken, { count: 2 });
    assign(takenAny, { count: 3 });
    const takenDoubled: number = taken.doubled;
    const takenAnyDoubled: number = takenAny.doubled;
    expect(taken.count).toBe(3);
    expect(takenDoubled).toBe(6);
    expect(takenAnyDoubled).toBe(6);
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
