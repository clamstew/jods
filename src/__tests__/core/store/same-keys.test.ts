import { describe, expect, it } from "vitest";
import { computed, json, store } from "../../../index";
import { batch } from "../../../batch";
import { STORE_CTX } from "../../../core/store/store-meta";

/**
 * The proxy traps count on this: a key that the store has is on the proxy's
 * target and has a live signal, and a computed key is one of those.
 */
const check = (s: any) => {
  const { signals, ck } = s[STORE_CTX];
  const live = [...signals].filter(([, signal]) => !signal[0].__del).map(([key]) => key);
  expect(new Set(live)).toEqual(new Set(Object.keys(s)));
  for (const key of live) expect(Object.getOwnPropertyDescriptor(s, key)?.enumerable).toBe(true);
  for (const key of ck) expect(live).toContain(key);
  expect(Object.keys(s.getState()).sort()).toEqual([...live].sort());
};

describe("signals, target and computed keys name the same keys", () => {
  const make = (): any =>
    store({
      a: 1,
      list: [1],
      double: computed(function (this: any) {
        return this.a * 2;
      }),
      get plain() {
        return 5;
      },
    } as any);

  it("from the start, and after keys come and go", () => {
    const s = make();
    check(s);
    s.b = 1;
    s.later = computed(() => s.a + 1);
    check(s);
    delete s.a;
    delete s.later;
    check(s);
    s.a = 3;
    s.later = computed(() => s.a + 1);
    s.setState({ c: 1, d: computed(() => 1) });
    check(s);
    expect(json(s)).toMatchObject({ a: 3, b: 1, c: 1, d: 1, double: 6, later: 4 });
  });

  it("with subscribers, in a batch, and for a key someone reads before it exists", () => {
    const s = make();
    const off = s.subscribe(() => void s.soon);
    check(s);
    batch(s, () => {
      s.soon = computed(() => s.a);
      delete s.list;
      check(s);
    });
    check(s);
    delete s.soon;
    check(s);
    off();
    check(s);
  });

  it("an unsubscribed function is on no signal, of this store or another", () => {
    const s = make();
    const other: any = store({ x: 1, deep: { y: 1 } });
    let runs = 0;
    const off = s.subscribe(() => {
      runs++;
      return [s.a, s.double, s.list.length, Object.keys(s), other.x, other.deep.y, "z" in other];
    });
    off();
    runs = 0;
    s.a = 2;
    s.list.push(1);
    other.x = 2;
    other.deep.y = 2;
    other.z = 1;
    expect(runs).toBe(0);
    for (const one of [s, other])
      for (const signal of one[STORE_CTX].signals.values()) {
        const left = [...signal[0].subscribers].filter((cb: any) => !cb.__m); // __m: a computed's own
        expect(left).toEqual([]);
      }
  });
});
