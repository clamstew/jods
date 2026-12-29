import { afterEach, describe, expect, it, vi } from "vitest";
import { batch } from "../../batch";
import { computed, store, flush, onUpdate } from "../..";
import { JodsElement } from "../../element";

// After 32 writes, a component that read more than 33 keys and has not drawn again looks them up, instead of going through all of them.
let id = 0;
const show = (render: () => unknown) => {
  const drawn = vi.fn();
  class Rows extends JodsElement {
    render() {
      drawn();
      return document.createTextNode(String(render()));
    }
  }
  const tag = `many-writes-${++id}`;
  Rows.define(tag);
  const el = document.createElement(tag) as JodsElement;
  document.body.append(el);
  drawn.mockClear();
  return { el, drawn, done: () => new Promise((r) => setTimeout(r)) };
};
const make = (n: number) => store({ rows: Array.from({ length: n }, (_, i) => ({ i, price: i, seen: 0 }) as Record<string, number>) });
afterEach(() => document.body.replaceChildren());

describe.each([
  ["one by one", (_: any, fn: () => void) => fn()],
  ["in a batch", (s: any, fn: () => void) => batch(s, fn)],
])("many writes %s", (_, write) => {
  it("to keys that it does not read draw nothing, and the first one to a key that it reads does", async () => {
    const s = make(50), { el, drawn, done } = show(() => s.rows.reduce((sum, r) => sum + r.price, 0));
    write(s, () => s.rows.forEach((r) => r.seen++));
    await done();
    expect(drawn).toHaveBeenCalledTimes(0);
    write(s, () => (s.rows[49].price += 1000));
    await done();
    expect(drawn).toHaveBeenCalledTimes(1);
    expect(el.textContent).toBe("2225");
    write(s, () => s.rows.forEach((r) => (r.price = 1)));
    await done();
    expect(drawn).toHaveBeenCalledTimes(2);
    expect(el.textContent).toBe("50");
  });

  it("reach it through a computed value, and when it reads all keys of a row", async () => {
    const s = make(50), cheap = computed(() => s.rows.filter((r) => r.price < 10).length);
    const count = show(() => cheap()), keys = show(() => s.rows.map((r) => Object.keys(r).length).join(""));
    write(s, () => s.rows.forEach((r) => r.seen++));
    write(s, () => (s.rows[40].price = 0));
    write(s, () => (s.rows[30].more = 1));
    await count.done();
    expect(count.el.textContent).toBe("11");
    expect(keys.el.textContent![30]).toBe("4");
    expect(count.drawn).toHaveBeenCalledTimes(1);
  });

  it("find a key that it began to follow when it wrote something itself", async () => {
    const s = store({ list: [] as { a: number }[], n: 0, other: 0 }), many = make(40);
    const { el, drawn, done } = show(() => {
      many.rows.forEach((r) => r.price);
      if (s.n < 1) s.list = [{ a: 1 }];
      return s.n + ":" + JSON.stringify(s.list);
    });
    write(s, () => Array.from({ length: 40 }, () => s.other++));
    write(s, () => (s.list[0].a = 2));
    await done();
    expect(drawn.mock.calls.length).toBeGreaterThan(0);
    s.n = 1;
    s.list[0].a = 3;
    await done();
    expect(el.textContent).toBe('1:[{"a":3}]');
  });
});

it("a key that a getter reads only later is found too", () => {
  const many = make(40), a = store({ x: 1 });
  const b = store({ o: { late: false, first: 1, second: 1, other: 0, get value(): number { return this.late ? this.second : this.first; } } });
  let runs = 0;
  // Later runs read nothing, so what the first one read still counts.
  onUpdate(a, () => {
    if (runs++) return;
    many.rows.forEach((r) => r.price);
    void b.o.value;
  });
  for (let i = 0; i < 40; i++) b.o.other++;
  b.o.late = true;
  const before = runs;
  b.o.second = 5;
  flush();
  expect(runs).toBe(before + 1);
});

it("a write to each of 8,000 rows does not go through all rows each time", () => {
  const time = (s: ReturnType<typeof make>) =>
    Math.min(
      ...[1, 2, 3].map(() => {
        const start = performance.now();
        for (const r of s.rows) r.seen++;
        return performance.now() - start;
      })
    );
  const alone = time(make(8000)), s = make(8000);
  show(() => s.rows.reduce((sum, r) => sum + r.price, 0));
  // Without a component it takes about as long. In 5.0.2 it took 5 to 8 times as long, and more with more rows.
  expect(time(s) / alone).toBeLessThan(3);
});
