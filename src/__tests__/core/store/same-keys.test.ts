import { describe, expect, it } from "vitest";
import { computed, json, store, flush, onUpdate } from "../../../index";
import { batch } from "../../../batch";
import { isComputed } from "../../../index";
import { bare } from "../../../core/store/engine";
import { readersOf } from "../../../test/engineTestUtils";
import { assign } from "../../../core/store/engine";

/** Every way to ask for the keys gives the same ones, and a computed key is one of them. */
const check = (s: any) => {
  const keys = Object.keys(s);
  expect(Reflect.ownKeys(s)).toEqual(keys);
  const listed: string[] = [];
  for (const key in s) listed.push(key);
  expect(listed).toEqual(keys);
  for (const key of keys) {
    expect(key in s).toBe(true);
    expect(Object.getOwnPropertyDescriptor(s, key)?.enumerable).toBe(true);
  }
  expect(Object.keys(json(s))).toEqual(keys);
  expect(Object.keys(json(s))).toEqual(keys);
  const raw = bare(s);
  for (const key of keys) expect(isComputed(raw[key]) && isComputed(s[key])).toBe(false);
};

describe("every way to ask for the keys of a store gives the same ones", () => {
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
    assign(s, { c: 1, d: computed(() => 1) });
    check(s);
    expect(json(s)).toMatchObject({ a: 3, b: 1, c: 1, d: 1, double: 6, later: 4 });
  });

  it("with subscribers, in a batch, and for a key someone reads before it exists", () => {
    const s = make();
    const off = onUpdate(s, () => void s.soon);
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

  it("an unsubscribed function reads nothing any more, of this store or another", () => {
    const s = make();
    const other: any = store({ x: 1, deep: { y: 1 } });
    let runs = 0;
    const off = onUpdate(s, () => {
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
    flush();
    expect(runs).toBe(0);
    expect([readersOf(s), readersOf(other)]).toEqual([0, 0]);
  });
});
