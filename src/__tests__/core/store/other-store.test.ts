import { expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../..";
import { batch } from "../../../batch";

const make = () => ({ a: store({ n: 0, m: 0 }), b: store({ x: 0, o: { p: 0 }, list: [{ t: 0 }], savedAt: 0 }) });
type Both = ReturnType<typeof make>;
const runs = (pair: Both, fn: () => void) => {
  let n = 0;
  onUpdate(pair.a, () => (n++, fn()));
  return (write: () => void) => {
    n = 0;
    write();
    flush();
    return n;
  };
};

// As in 4.x: it may write to the other store later, and would never end.
it.each<[string, (b: Both["b"]) => unknown]>([
  ["json(b)", (b) => json(b)],
  ["b.getState()", (b) => json(b as any)],
  ["JSON.stringify(b)", (b) => JSON.stringify(b)],
])("a subscriber that takes another store as a whole, with %s, hears of all changes in its own store only", (_, take) => {
  for (const own of [true, false]) {
    const pair = make(), { a, b } = pair;
    const ran = runs(pair, () => void (own && a.n, take(b)));
    expect(ran(() => b.x++)).toBe(0);
    expect(ran(() => b.o.p++)).toBe(0);
    expect(ran(() => b.list.push({ t: 1 }))).toBe(0);
    expect(ran(() => a.n++)).toBe(1);
    expect(ran(() => a.m++)).toBe(1);
  }
});

it.each<[string, (b: Both["b"]) => unknown]>([
  ["a key", (b) => b.x],
  ["{ ...b }", (b) => ({ ...b })],
  ["a computed value of it", ((c: any) => (b: Both["b"]) => (c ||= computed(() => json(b)))())(0)],
])("single values of another store wake a subscriber: %s", (_, take) => {
  const pair = make(), { a, b } = pair;
  const ran = runs(pair, () => void take(b));
  expect(ran(() => b.x++)).toBe(1);
  expect(ran(() => a.n++)).toBe(0);
});

it("saving two stores and writing the time into the second one ends after one request", async () => {
  const { a, b } = make(), sent: unknown[] = [];
  onUpdate(a, () => {
    const body = [json(a).n, json(b).x];
    void Promise.resolve().then(() => {
      if (sent.push(body) < 20) b.savedAt = sent.length;
    });
  });
  await new Promise((done) => setTimeout(done, 5));
  expect(sent).toEqual([[0, 0]]);
  a.n++;
  await new Promise((done) => setTimeout(done, 5));
  expect(sent).toEqual([[0, 0], [1, 0]]);
});

it("a computed value of the other store is no reason either, when json() reads it", () => {
  const a = store({ n: 0 }), b = store({ savedAt: 0, saved: computed((): boolean => b.savedAt > 0) }) as any;
  const fn = vi.fn(() => void json(b));
  onUpdate(a, fn);
  b.savedAt = 1;
  batch(b, () => (b.savedAt = 2));
  flush();
  expect(fn).toHaveBeenCalledTimes(1);
});

it("a computed value follows all of a store that it takes as a whole", () => {
  const { b } = make(), all = computed(() => json(b).o.p);
  expect(all()).toBe(0);
  b.o.p = 5;
  expect(all()).toBe(5);
});
