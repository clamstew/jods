import { afterEach, describe, expect, it } from "vitest";
import { computed, json, store } from "../../../index";
import { batch } from "../../../batch";
import { JodsElement } from "../../../element";
import { html } from "../../../html";
import { persist } from "../../../persist";

const tick = () => new Promise<void>((done) => setTimeout(done));
const text = JSON.stringify;
let tags = 0;

afterEach(() => document.body.replaceChildren());

/** Three readers of `read()` that do not belong to the store, and what each saw last. */
function readers(read: () => unknown) {
  const other = store({ z: 0 });
  let last = "";
  const stop = other.subscribe(() => {
    last = text(read());
  });
  const value = computed(() => text(read()));
  class Reader extends JodsElement {
    render() {
      return html`${text(read())}`;
    }
  }
  const tag = "store-in-store-" + tags++;
  Reader.define(tag);
  const el = document.body.appendChild(document.createElement(tag));
  value();
  return {
    stop,
    el,
    async see(want: unknown) {
      await tick();
      expect({ element: el.textContent, subscriber: last, computed: value() }).toEqual({
        element: text(want),
        subscriber: text(want),
        computed: text(want),
      });
    },
  };
}

const two = () => {
  const box: any = store({ a: 0, b: 0 });
  return { box, s: store<any>({ box }) };
};

describe("a store inside a store", () => {
  it("shows every change made by its own name", async () => {
    const { s, box } = two();
    const { see } = readers(() => [s.box.a, s.box.b]);
    box.a++;
    await see([1, 0]);
    box.a++;
    await see([2, 0]);
    box.b++;
    await see([2, 1]);
  });

  it("shows changes made by either name", async () => {
    const { s, box } = two();
    const { see } = readers(() => s.box.a);
    s.box.a = 1;
    await see(1);
    box.a = 2;
    await see(2);
    s.box.a = 1;
    await see(1);
    expect(box.a).toBe(1);
  });

  it("objects and lists in the inner store, one change at a time", async () => {
    const box: any = store({ user: { name: "Ann" }, list: [{ n: 1 }] });
    const s: any = store({ box });
    const { see } = readers(() => [s.box.user.name, s.box.list.map((item: any) => item.n)]);
    box.user.name = "Bo";
    await see(["Bo", [1]]);
    box.list[0].n = 2;
    await see(["Bo", [2]]);
    box.list.push({ n: 3 });
    await see(["Bo", [2, 3]]);
    // Through the parent: the inner store hears it too, and holds no proxy.
    s.box.user.name = "Cy";
    s.box.list[0] = s.box.list[1];
    await see(["Cy", [3, 3]]);
    expect(json(box)).toEqual({ user: { name: "Cy" }, list: [{ n: 3 }, { n: 3 }] });
  });

  it("a write through the parent tells the subscribers of both, a write by its own name only its own", () => {
    const { s, box } = two();
    box.user = { name: "Ann" };
    let parent = 0;
    let inner = 0;
    s.subscribe(() => parent++, { skipInitialCall: true });
    box.subscribe(() => inner++, { skipInitialCall: true });
    s.box.user.name = "Bo";
    expect([parent, inner]).toEqual([1, 1]);
    box.user.name = "Cy";
    expect([parent, inner]).toEqual([1, 2]);
  });

  it("two levels deep, with objects and lists", async () => {
    const inner: any = store({ user: { name: "Ann" }, list: [1] });
    const top: any = store({ middle: store<any>({ inner }) });
    const { see } = readers(() => [
      top.middle.inner.user.name,
      top.middle.inner.list.map((n: number) => n),
    ]);
    inner.user.name = "Bo";
    inner.list.push(2);
    await see(["Bo", [1, 2]]);
    inner.list.reverse();
    inner.user = { name: "Cy" };
    await see(["Cy", [2, 1]]);
  });

  it("stores in a list", async () => {
    const x: any = store({ n: 0 });
    const y: any = store({ n: 0 });
    const s: any = store({ list: [x, y] });
    const { see } = readers(() => s.list.map((item: any) => item.n));
    x.n = 1;
    await see([1, 0]);
    s.list.reverse();
    x.n = 2;
    await see([0, 2]);
  });

  it("one store in two parents", async () => {
    const box: any = store({ a: 0 });
    const s: any = store({ box });
    const p: any = store({ box });
    const { see } = readers(() => [s.box.a, p.box.a]);
    box.a++;
    await see([1, 1]);
    s.box.a++;
    await see([2, 2]);
    p.box.a++;
    await see([3, 3]);
  });

  it("follows the store that is there now", async () => {
    const { s, box } = two();
    const next: any = store({ a: 5 });
    const { see } = readers(() => s.box?.a ?? "none");
    box.a++;
    await see(1);
    s.box = next;
    next.a++;
    box.a++;
    await see(6);
    delete s.box;
    next.a++;
    await see("none");
  });

  it("a computed, a new key, a batch and setState() in the inner store", async () => {
    const box: any = store({ a: 1 });
    box.double = computed(() => box.a * 2);
    const s: any = store({ box });
    const { see } = readers(() => [s.box.double, s.box.more ?? null]);
    box.a++;
    await see([4, null]);
    batch(box, () => {
      box.a = 5;
      box.more = 1;
    });
    await see([10, 1]);
    box.setState({ a: 6, more: 2 });
    await see([12, 2]);
  });

  it("two stores that hold each other", async () => {
    const a: any = store({ n: 0 });
    const b: any = store({ a });
    a.b = b;
    const { see } = readers(() => b.a.b.a.n);
    a.n++;
    await see(1);
    a.n++;
    await see(2);
  });

  it("stores that hold each other give the same objects at every level", () => {
    const a: any = store({ list: [{ n: 0 }] });
    const b: any = store({ a });
    a.b = b;
    expect(b.a.b.a.b.a).toBe(b.a.b.a);
    expect(b.a.b.a.list[0]).toBe(b.a.list[0]);
    b.a.b.a.list[0].n = 1;
    expect(a.list[0].n).toBe(1);
  });

  it("json() of the parent is never old, and the same object while nothing changes", () => {
    const { s, box } = two();
    s.x = { y: 1 };
    const first = json(s);
    expect(json(s)).toBe(first);
    box.a++;
    const second = json(s);
    expect(second).toEqual({ box: { a: 1, b: 0 }, x: { y: 1 } });
    expect(second.x).toBe(first.x);
    expect(json(s)).toBe(second);
    s.x.y++;
    box.b++;
    expect(json(s)).toEqual({ box: { a: 1, b: 1 }, x: { y: 2 } });
    expect(first.box).toEqual({ a: 0, b: 0 });
    delete s.box;
    expect(json(s)).toEqual({ x: { y: 2 } });
  });

  it("json() with stores in a list, a computed next to it, and a computed inside", () => {
    const item: any = store({ n: 1 });
    item.double = computed(() => item.n * 2);
    const s: any = store({ list: [item], first: 0 });
    s.sum = computed(() => s.list[0].double + 1);
    expect(json(s)).toEqual({ list: [{ n: 1, double: 2 }], first: 0, sum: 3 });
    item.n = 2;
    expect(json(s)).toEqual({ list: [{ n: 2, double: 4 }], first: 0, sum: 5 });
    batch(s, () => {
      item.n = 3;
      expect(json(s).sum).toBe(7);
    });
    expect(json(s).list[0].double).toBe(6);
  });

  it("json() and batch() of the inner store work through the parent", () => {
    const { s, box } = two();
    batch(s.box, () => {
      s.box.b = 1;
      s.box.b = 0;
    });
    expect(json(s.box)).toEqual({ a: 0, b: 0 });
    box.a++;
    expect(json(s.box)).toEqual({ a: 1, b: 0 });
  });

  it("json() of two stores that hold each other ends", () => {
    const a: any = store({ n: 0 });
    const b: any = store({ a });
    a.b = b;
    expect(json(a).b.a.n).toBe(0);
    a.n++;
    expect(json(a).n).toBe(1);
    expect(json(b).a.n).toBe(1);
  });

  it("persist() on the parent saves the new value, not the old one", async () => {
    const { s, box } = two();
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
      removeItem: (key: string) => void saved.delete(key),
    };
    const stop = await persist(storage, s, { key: "box", throttleMs: 0 });
    for (const a of [1, 2]) {
      box.a = a;
      await new Promise((done) => setTimeout(done, 20));
      expect(saved.get("box")).toContain(`"a":${a}`);
    }
    stop();
  });

  it("leaves nothing behind when the readers stop", async () => {
    const { s, box } = two();
    const { stop, el, see } = readers(() => s.box.a);
    box.a++;
    await see(1);
    const sc = box[Symbol.for("jods.sc")];
    const held = () => sc.signals.get("a")[0].subscribers.size;
    // The computed stays until it is dropped with everything that reads it.
    expect(held()).toBe(3);
    stop();
    el.remove();
    expect(held()).toBe(1);
  });
});
